# Wielka mała niespodzianka

A responsive Polish baby shower voting page with Google sign-in and a personalized BLIK transfer title.

## GitHub Pages

Once GitHub Pages is enabled for this repository, the site URL is:

https://simon1pl.github.io/BabyShower/

## Run locally

Serve this folder from a local web server (for example, `npx serve .`) and open the URL it prints. Google Identity Services requires an OAuth client ID and an allowed JavaScript origin; sign-in will not work from a `file://` URL.

## Configure Google sign-in

1. In Google Cloud Console, configure the OAuth consent screen and create an OAuth 2.0 Client ID of type **Web application**.
2. Add each exact origin where the app is served to **Authorized JavaScript origins**: `https://simon1pl.github.io` for GitHub Pages (without `/BabyShower/`), plus the exact local development origin if needed (for example, `http://localhost:3000`).
3. The Google Client ID is configured in `app.js`.
4. Serve the app from an authorized origin and sign in with the Google button.

The app remembers the last Google email and team choice in this browser and restores a browser-local session after refresh. Contribution data is fetched from the API on every page load, not cached locally. The remembered session is only a convenience: the app does not store Google credentials or verify the remembered email on a server, and anyone using this browser can access or change the local data. Use **Wyloguj** to end the remembered session. The data is not shared across devices. Automatic Google account selection is disabled so you can choose the right account when signing in after logout.

After sign-in, choose a team to display the corresponding transfer title:

- Chłopczyk: `Ch - your-google-email-prefix`
- Dziewczynka: `D - your-google-email-prefix`

Clicking a team opens an in-page dialog with the BLIK phone number and a transfer title made from the team prefix and the part of the signed-in email before `@`.

The page displays the email from Google's sign-in credential in the browser. This standalone front end does not verify Google credentials on a server or record votes.

## Voting results

The page automatically fetches contributions from the BLIK endpoint when it loads; a loader hides the team cards and personal summary until the response arrives. **Odśwież BLIK** requests the latest data again. No example contributions are used. If loading fails, the page shows an error and retry button instead of displaying totals. When logged out, hovering over or focusing a team shows a sign-in hint; the persistent Google sign-in prompt also remains above the teams. Selection is unavailable until signed in. Valid transfer titles beginning with `Ch-` or `D-` update team totals and odds, and multiple transfers for one participant are summed. Each team card publicly lists the identifiers from matching transfer titles in lowercase, without the team prefix or whitespace. The BLIK payment can be any amount. Transfer registration usually appears immediately, within 30 seconds at most. Withdrawals are not available. A participant summary estimates a win at the current odds (contribution multiplied by odds, including the contribution); it is only an estimate, not a payable amount. A selected team can be changed until a matching BLIK transfer is found; once confirmed, it is locked for that account in the current browser. Enforcing the choice across devices or preventing tampering requires server-side vote storage.

## Refresh BLIK

The **Odśwież BLIK** button is in the signed-in participant summary. Page load and manual refresh both send a GET to [the Azure transfer-email endpoint](https://azurefunctionstradingapp.azurewebsites.net/api/alior/transfer-emails). The endpoint returns a JSON array of transfers with a `title` string and a numeric PLN `amount`. The app updates the team totals and personal summary from that array.

For local testing or GitHub Pages, the app calls the same Azure URL. Azure must allow the page's origin through CORS. On GitHub Pages, the origin is `https://simon1pl.github.io`.
