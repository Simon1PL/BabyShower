// Add the OAuth 2.0 Client ID for a Web application from Google Cloud Console.
const GOOGLE_CLIENT_ID = "256282070744-llia4vua8lnpebb1bg2q7peb9drt8cf8.apps.googleusercontent.com";

const accountStatus = document.querySelector("#account-status");
const googleButton = document.querySelector("#google-button");
const signOutButton = document.querySelector("#sign-out");
const refreshBlikButton = document.querySelector("#refresh-blik");
const blikResults = document.querySelector("#blik-results");
const blikStatus = document.querySelector("#blik-status");
let blikRequest = null;
const messageText = document.querySelector("#message-text");
const voteMessage = document.querySelector("#vote-message");
const blikDialog = document.querySelector("#blik-dialog");
const blikDialogChoice = document.querySelector("#blik-dialog-choice");
const blikDialogTransferTitle = document.querySelector("#blik-dialog-transfer-title");
const personalVoteSummary = document.querySelector("#personal-vote-summary");
const personalVoteDetails = document.querySelector("#personal-vote-details");
const teamCards = [...document.querySelectorAll(".team-card")];
const teamGrid = document.querySelector("#team-grid");
const resultsLoader = document.querySelector("#results-loader");
const resultsError = document.querySelector("#results-error");
const resultsErrorText = document.querySelector("#results-error-text");
const retryResultsButton = document.querySelector("#retry-results");
const loginRequiredMessage = document.querySelector("#login-required-message");

let currentContributions = [];
let hasLoadedContributions = false;
let hasConflictingTeamPayments = false;
let isTeamLocked = false;

const choices = {
  boy: { label: "Ch", name: "Chłopczyk" },
  girl: { label: "D", name: "Dziewczynka" },
};

const moneyFormatter = new Intl.NumberFormat("pl-PL", {
  style: "currency",
  currency: "PLN",
});

function getVoterLabel(count) {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;

  if (count === 1) return "osoba w drużynie";
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return "osoby w drużynie";
  }
  return "osób w drużynie";
}

function parseTransferAmount(amount) {
  if (typeof amount === "number") {
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }
  if (typeof amount !== "string") return null;

  const cleaned = amount.trim().replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastPeriod = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > lastPeriod) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastPeriod > lastComma) {
    normalized = cleaned.replace(/,/g, "");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function getContributionFromTransfer(transfer) {
  if (typeof transfer.title !== "string") return null;

  const titleMatch = transfer.title.trim().match(/^(Ch|D)\s*-\s*(.+)$/i);
  const amountPln = parseTransferAmount(transfer.amount);
  if (!titleMatch || amountPln === null) return null;

  const emailPrefix = titleMatch[2].trim();
  if (!emailPrefix) return null;

  return {
    team: titleMatch[1].toLowerCase() === "ch" ? "boy" : "girl",
    voterId: emailPrefix.toLocaleLowerCase("pl-PL"),
    emailPrefix,
    amountPln,
  };
}

function renderVoteResults(contributions) {
  const teamTotals = {
    boy: { voters: new Set(), amount: 0 },
    girl: { voters: new Set(), amount: 0 },
  };

  contributions.forEach(({ team, voterId, amountPln }) => {
    teamTotals[team].voters.add(voterId);
    teamTotals[team].amount += amountPln;
  });

  if (signedInEmail && selectedChoice) {
    const emailPrefix = signedInEmail.split("@", 1)[0].toLocaleLowerCase("pl-PL");
    const alreadyCounted = contributions.some(
      (contribution) => contribution.emailPrefix?.toLocaleLowerCase("pl-PL") === emailPrefix,
    );
    if (!alreadyCounted) {
      teamTotals[selectedChoice].voters.add(`pending:${signedInEmail.toLocaleLowerCase("pl-PL")}`);
    }
  }

  const totalAmount = teamTotals.boy.amount + teamTotals.girl.amount;
  const totalVoters = new Set([
    ...teamTotals.boy.voters,
    ...teamTotals.girl.voters,
  ]).size;
  const oddsFormatter = new Intl.NumberFormat("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  Object.entries(teamTotals).forEach(([team, totals]) => {
    const voterCount = totals.voters.size;
    const percentage = totalVoters ? Math.round((voterCount / totalVoters) * 100) : 0;
    const odds = totalAmount && totals.amount
      ? oddsFormatter.format(totalAmount / totals.amount)
      : "—";
    document.querySelector(`[data-vote-count="${team}"]`).textContent = String(voterCount);
    document.querySelector(`[data-vote-label="${team}"]`).textContent = getVoterLabel(voterCount);
    document.querySelector(`[data-vote-odds="${team}"]`).textContent = odds;

    const meter = document.querySelector(`[data-vote-bar="${team}"]`).parentElement;
    meter.setAttribute("aria-valuenow", String(percentage));
    meter.setAttribute(
      "aria-valuetext",
      `${voterCount} ${getVoterLabel(voterCount)}, aktualny kurs ${odds}`,
    );
    meter.firstElementChild.style.width = `${percentage}%`;
  });
}

function appendPersonalDetail(container, label, value) {
  const row = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  row.append(term, description);
  container.append(row);
}

function renderPersonalVoteSummary(email) {
  personalVoteDetails.replaceChildren();
  personalVoteSummary.hidden = !email || !hasLoadedContributions;
  personalVoteSummary.classList.toggle("summary-boy", Boolean(email && selectedChoice === "boy"));
  personalVoteSummary.classList.toggle("summary-girl", Boolean(email && selectedChoice === "girl"));
  if (!email) return;

  const emailPrefix = email.split("@", 1)[0].toLocaleLowerCase("pl-PL");
  const personalContributions = currentContributions.filter(
    (contribution) => contribution.emailPrefix?.toLocaleLowerCase("pl-PL") === emailPrefix,
  );
  if (!selectedChoice) {
    const recordedTeams = new Set(personalContributions.map(({ team }) => team));
    if (recordedTeams.size > 1) {
      const conflictNotice = document.createElement("p");
      conflictNotice.className = "personal-vote-empty";
      conflictNotice.textContent =
        "Dane zawierają wpłaty na obie drużyny. Skontaktuj się z organizatorem przed dalszym głosowaniem.";
      personalVoteDetails.append(conflictNotice);
      return;
    }

    const emptyState = document.createElement("p");
    emptyState.className = "personal-vote-empty";
    emptyState.textContent = personalContributions.length
      ? "Znaleźliśmy Twoją wpłatę. Odśwież dane BLIK, aby sprawdzić jej tytuł."
      : "Nie znaleźliśmy jeszcze Twojej wpłaty. Możesz zmieniać drużynę do czasu jej zarejestrowania.";
    personalVoteDetails.append(emptyState);
    return;
  }

  const amountPaid = personalContributions
    .filter(({ team }) => team === selectedChoice)
    .reduce((sum, contribution) => sum + contribution.amountPln, 0);
  const totalPool = currentContributions.reduce((sum, contribution) => sum + contribution.amountPln, 0);
  const teamPool = currentContributions
    .filter(({ team }) => team === selectedChoice)
    .reduce((sum, contribution) => sum + contribution.amountPln, 0);
  const currentOdds = totalPool > 0 && teamPool > 0 ? totalPool / teamPool : null;
  const entry = document.createElement("article");
  entry.className = "personal-vote-entry";

  const heading = document.createElement("h4");
  heading.textContent = `Wybrana drużyna: ${choices[selectedChoice].name}`;
  const details = document.createElement("dl");
  appendPersonalDetail(
    details,
    "Wpłacono",
    amountPaid ? moneyFormatter.format(amountPaid) : "Brak zarejestrowanych wpłat",
  );
  if (amountPaid > 0 && currentOdds !== null) {
    appendPersonalDetail(
      details,
      "Szacowana wygrana przy obecnym kursie (łącznie z wpłatą)",
      moneyFormatter.format(amountPaid * currentOdds),
    );
  }

  const increaseButton = document.createElement("button");
  increaseButton.className = "increase-contribution";
  increaseButton.type = "button";
  increaseButton.textContent = amountPaid > 0 ? "Zwiększ stawkę!" : "Pokaż dane do wpłaty";
  increaseButton.addEventListener("click", () => {
    openBlikDetails(choices[selectedChoice], email);
  });

  const paymentRefreshHint = document.createElement("p");
  paymentRefreshHint.className = "payment-refresh-hint";
  paymentRefreshHint.textContent =
    "Po wpłacie kliknij „Odśwież BLIK”. Zarejestrowanie wpłaty może zająć do 24 godzin, ale zazwyczaj trwa dużo krócej.";

  entry.append(heading, details, increaseButton);
  entry.append(paymentRefreshHint);
  personalVoteDetails.append(entry);

  const lockNote = document.createElement("p");
  lockNote.className = "personal-vote-empty";
  lockNote.textContent = isTeamLocked
    ? amountPaid > 0 && currentOdds !== null
      ? "To tylko szacunek — kurs może się zmienić."
      : "Wybrana drużyna zostanie zablokowana po zarejestrowaniu wpłaty."
    : "Możesz zmienić drużynę do czasu zarejestrowania wpłaty.";
  personalVoteDetails.append(lockNote);
}

let signedInEmail = "";
let selectedChoice = "";
const rememberedAccountStorageKey = "baby-shower-last-account";

function showMessage(message, isError = false) {
  voteMessage.hidden = false;
  messageText.textContent = message;
  voteMessage.classList.toggle("has-error", isError);
}

function showRememberedAccount() {
  const rememberedEmail = localStorage.getItem(rememberedAccountStorageKey);
  accountStatus.textContent = rememberedEmail
    ? `Ostatnio używane konto: ${rememberedEmail} — zaloguj się ponownie`
    : "Zaloguj się, aby zagłosować";
}

function updateSelectedTeam(team) {
  if (!Object.prototype.hasOwnProperty.call(choices, team)) return false;
  if (hasConflictingTeamPayments || (isTeamLocked && selectedChoice !== team)) return false;

  selectedChoice = team;
  if (signedInEmail) {
    localStorage.setItem(getTeamStorageKey(signedInEmail), selectedChoice);
  }
  syncTeamCards();
  renderPersonalVoteSummary(signedInEmail);
  renderVoteResults(currentContributions);
  return true;
}

function getTeamStorageKey(email) {
  return `baby-shower-team:${email.toLocaleLowerCase("pl-PL")}`;
}

function syncTeamCards() {
  teamCards.forEach((card) => {
    const isSelected = card.dataset.choice === selectedChoice;
    const actionLabel = card.querySelector(".card-action-label");
    const isLockedOut = hasConflictingTeamPayments ||
      (isTeamLocked && (!selectedChoice || selectedChoice !== card.dataset.choice));

    card.disabled = !hasLoadedContributions || Boolean(isLockedOut);
    card.setAttribute("aria-disabled", String(!signedInEmail || card.disabled));
    if (!signedInEmail) {
      card.setAttribute("aria-describedby", "login-required-message");
    } else {
      card.removeAttribute("aria-describedby");
    }
    card.classList.toggle("is-selected", Boolean(selectedChoice && isSelected));
    card.classList.toggle("is-not-selected", Boolean(selectedChoice && !isSelected));
    card.setAttribute("aria-pressed", String(Boolean(selectedChoice && isSelected)));
    actionLabel.textContent = selectedChoice === card.dataset.choice
      ? isTeamLocked ? "Wpłata zarejestrowana" : "Wybrana — możesz zmienić"
      : `Głosuję na ${card.dataset.choice === "boy" ? "chłopczyka" : "dziewczynkę"}`;
  });
}

function openBlikDetails(choice, email) {
  const emailPrefix = email.split("@", 1)[0];
  if (!emailPrefix) {
    showMessage("Nie udało się utworzyć tytułu przelewu z adresu Google.", true);
    return;
  }

  if (typeof blikDialog.showModal !== "function") {
    showMessage("Ta przeglądarka nie obsługuje okna z danymi BLIK.", true);
    return;
  }

  blikDialogChoice.textContent = `Dziękujemy za głos na: ${choice.name}.`;
  blikDialogTransferTitle.textContent = `${choice.label} - ${emailPrefix}`;
  renderPersonalVoteSummary(email);
  if (!blikDialog.open) {
    blikDialog.showModal();
  }
  voteMessage.hidden = true;
}

function setSignedIn(email) {
  signedInEmail = email;
  loginRequiredMessage.hidden = true;
  localStorage.setItem(rememberedAccountStorageKey, email);
  accountStatus.textContent = email;
  googleButton.hidden = true;
  signOutButton.hidden = false;
  refreshBlikButton.hidden = false;
  const savedChoice = localStorage.getItem(getTeamStorageKey(email));
  const emailPrefix = email.split("@", 1)[0].toLocaleLowerCase("pl-PL");
  const personalContributions = currentContributions.filter(
    (contribution) => contribution.emailPrefix?.toLocaleLowerCase("pl-PL") === emailPrefix,
  );
  const contributionTeams = new Set(personalContributions.map(({ team }) => team));
  const contributionChoice = contributionTeams.size === 1
    ? personalContributions[0].team
    : "";
  const hasSavedChoice = Object.prototype.hasOwnProperty.call(choices, savedChoice);
  hasConflictingTeamPayments = contributionTeams.size > 1;
  isTeamLocked = contributionTeams.size > 0;
  selectedChoice = isTeamLocked
    ? contributionChoice || (hasSavedChoice ? savedChoice : "")
    : hasSavedChoice ? savedChoice : "";
  if (!savedChoice && selectedChoice) {
    localStorage.setItem(getTeamStorageKey(email), selectedChoice);
  }
  syncTeamCards();
  renderPersonalVoteSummary(email);
  renderVoteResults(currentContributions);
  voteMessage.hidden = true;
}

function clearSignedIn() {
  signedInEmail = "";
  selectedChoice = "";
  localStorage.removeItem(rememberedAccountStorageKey);
  hasConflictingTeamPayments = false;
  isTeamLocked = false;
  showRememberedAccount();
  loginRequiredMessage.hidden = !hasLoadedContributions;
  googleButton.hidden = false;
  signOutButton.hidden = true;
  refreshBlikButton.hidden = true;
  refreshBlikButton.disabled = false;
  blikResults.hidden = true;
  personalVoteDetails.replaceChildren();
  personalVoteSummary.hidden = true;
  voteMessage.hidden = true;
  if (blikDialog.open) blikDialog.close();
  syncTeamCards();
  renderVoteResults(currentContributions);
}

function getEmailFromCredential(credential) {
  const encodedPayload = credential.split(".")[1];
  if (!encodedPayload) {
    throw new Error("Nieprawidłowe dane logowania Google.");
  }

  const base64 = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
  const bytes = Uint8Array.from(window.atob(base64), (character) => character.charCodeAt(0));
  const payload = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof payload.email !== "string" || !payload.email) {
    throw new Error("Konto Google nie udostępniło adresu e-mail.");
  }

  return payload.email;
}

function handleGoogleCredential(response) {
  try {
    setSignedIn(getEmailFromCredential(response.credential));
  } catch (error) {
    showMessage(error.message, true);
  }
}

function initializeGoogleSignIn() {
  if (GOOGLE_CLIENT_ID.startsWith("YOUR_")) {
    googleButton.innerHTML = '<span class="setup-notice">Dodaj Google Client ID w pliku app.js</span>';
    showMessage("Logowanie Google wymaga skonfigurowania OAuth Client ID.");
    return;
  }

  if (!window.google?.accounts?.id) {
    googleButton.innerHTML = '<span class="setup-notice">Nie udało się załadować logowania Google</span>';
    showMessage("Nie udało się załadować logowania Google. Odśwież stronę i spróbuj ponownie.", true);
    return;
  }

  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleCredential,
    auto_select: false,
  });
  window.google.accounts.id.renderButton(googleButton, {
    type: "standard",
    theme: "outline",
    size: "medium",
    text: "signin_with",
    shape: "pill",
    logo_alignment: "left",
  });
}

function closeBlikDialog() {
  blikDialog.close();
}

document.querySelector("#close-blik-dialog").addEventListener("click", closeBlikDialog);
document.querySelector("#confirm-blik-dialog").addEventListener("click", closeBlikDialog);

teamCards.forEach((card) => {
  card.disabled = true;
  card.addEventListener("click", () => {
    if (!signedInEmail) {
      showMessage("Najpierw zaloguj się przez Google, aby oddać głos.", true);
      return;
    }

    if (!updateSelectedTeam(card.dataset.choice)) return;

    const choice = choices[selectedChoice];
    openBlikDetails(choice, signedInEmail);
  });
});

function showContributionError(message) {
  resultsLoader.hidden = true;
  resultsErrorText.textContent = message;
  resultsError.hidden = false;
}

async function refreshContributions() {
  if (blikRequest) return;

  const controller = new AbortController();
  blikRequest = controller;
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  hasLoadedContributions = false;
  resultsLoader.hidden = false;
  resultsError.hidden = true;
  teamGrid.hidden = true;
  personalVoteSummary.hidden = true;
  loginRequiredMessage.hidden = true;
  blikResults.hidden = true;
  refreshBlikButton.disabled = Boolean(signedInEmail);
  syncTeamCards();

  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const endpoint = local
    ? "http://localhost:7073/api/alior/blik-transfers"
    : "/api/alior/blik-transfers";

  try {
    const response = await fetch(endpoint, { method: "POST", signal: controller.signal });
    if (response.status === 429) {
      showContributionError("Bank ograniczył liczbę odczytów. Spróbuj ponownie później.");
      return;
    }
    if (!response.ok) throw new Error("BLIK refresh failed");

    const { transfers } = await response.json();
    if (controller.signal.aborted) return;
    if (!Array.isArray(transfers)) throw new Error("BLIK endpoint returned an invalid response");

    currentContributions = transfers
      .map(getContributionFromTransfer)
      .filter((contribution) => contribution !== null);
    hasLoadedContributions = true;
    resultsLoader.hidden = true;
    resultsError.hidden = true;
    teamGrid.hidden = false;
    loginRequiredMessage.hidden = Boolean(signedInEmail);
    if (signedInEmail) {
      const emailPrefix = signedInEmail.split("@", 1)[0].toLocaleLowerCase("pl-PL");
      const personalContributions = currentContributions.filter(
        (contribution) => contribution.emailPrefix?.toLocaleLowerCase("pl-PL") === emailPrefix,
      );
      const contributionTeams = new Set(personalContributions.map(({ team }) => team));
      const savedChoice = localStorage.getItem(getTeamStorageKey(signedInEmail));
      const hasSavedChoice = Object.prototype.hasOwnProperty.call(choices, savedChoice);

      hasConflictingTeamPayments = contributionTeams.size > 1;
      isTeamLocked = contributionTeams.size > 0;
      if (contributionTeams.size === 1) {
        selectedChoice = personalContributions[0].team;
        localStorage.setItem(getTeamStorageKey(signedInEmail), selectedChoice);
      } else if (contributionTeams.size > 1) {
        selectedChoice = hasSavedChoice ? savedChoice : "";
      }
    }
    syncTeamCards();
    renderPersonalVoteSummary(signedInEmail);
    renderVoteResults(currentContributions);

    if (signedInEmail) {
      blikStatus.textContent = currentContributions.length ? "" : "Brak pasujących przelewów BLIK.";
      blikResults.hidden = currentContributions.length > 0;
    }
  } catch {
    if (timedOut) {
      showContributionError("Przekroczono czas oczekiwania na aktualne wyniki. Spróbuj ponownie.");
    } else if (!controller.signal.aborted) {
      showContributionError("Nie udało się pobrać aktualnych wyników. Sprawdź połączenie z API i spróbuj ponownie.");
    }
  } finally {
    window.clearTimeout(timeoutId);
    if (blikRequest === controller) {
      blikRequest = null;
      refreshBlikButton.disabled = false;
    }
  }
}

refreshBlikButton.addEventListener("click", refreshContributions);
retryResultsButton.addEventListener("click", refreshContributions);

signOutButton.addEventListener("click", () => {
  if (window.google?.accounts?.id) {
    window.google.accounts.id.disableAutoSelect();
  }
  clearSignedIn();
});

initializeGoogleSignIn();
const rememberedEmail = localStorage.getItem(rememberedAccountStorageKey);
if (rememberedEmail) {
  setSignedIn(rememberedEmail);
} else {
  showRememberedAccount();
  renderVoteResults(currentContributions);
}
refreshContributions();
