# Wielka mała niespodzianka

A responsive Polish baby shower voting page with Google sign-in and a personalized BLIK transfer title.

## Run locally

Serve this folder from a local web server (for example, `npx serve .`) and open the URL it prints. Google Identity Services requires an OAuth client ID and an allowed JavaScript origin; sign-in will not work from a `file://` URL.

## Configure Google sign-in

1. In Google Cloud Console, configure the OAuth consent screen and create an OAuth 2.0 Client ID of type **Web application**.
2. Add each exact origin where the app is served to **Authorized JavaScript origins** (for example, `http://localhost:3000` and `https://YOUR-USERNAME.github.io`).
3. The Google Client ID is configured in `app.js`.
4. Serve the app from an authorized origin and sign in with the Google button.

Returning users may be signed in automatically by Google when their browser session and consent allow it. The app does not store the email as proof of sign-in; Google must provide a fresh sign-in credential when the page loads.

After sign-in, choose a team to display the corresponding transfer title:

- Chłopczyk: `Ch - your-google-email-prefix`
- Dziewczynka: `D - your-google-email-prefix`

Clicking a team opens an in-page dialog with the BLIK phone number and a transfer title made from the team prefix and the part of the signed-in email before `@`.

The page displays the email from Google's sign-in credential in the browser. This standalone front end does not verify Google credentials on a server or record votes.

## Sample voting results

The BLIK payment can be any amount. After paying, click **Odśwież BLIK**; transfer registration can take up to 24 hours, though it is usually much faster. Withdrawals are not available. For participants with recorded contributions, the summary shows an estimated win at the current odds (contribution multiplied by odds, including the contribution); it is only an estimate, not a payable amount. Initial displayed results are hardcoded in `app.js` as sample contributions in PLN, including a test participant with the email prefix `email-prefix` (the full email address is not stored). After clicking **Odśwież BLIK**, valid `Ch - email-prefix` and `D - email-prefix` transfers update the team totals and odds. The signed-in participant summary is shown above the team choices. A selected team can be changed until a matching BLIK transfer is found; once confirmed, it is locked for that account in the current browser. Enforcing the choice across devices or preventing tampering requires server-side vote storage.

## Refresh BLIK

The **Odśwież BLIK** button is in the signed-in participant summary. It makes a manual POST and displays every transfer returned by the endpoint. For local testing, serve BabyShower on an authorized Google origin and run the Functions host on port 7072 with CORS enabled for that exact origin, for example `func start --port 7072 --cors http://localhost:3000`.

For a hosted deployment, route same-origin `POST /api/alior/blik-transfers` through a server-side proxy to the Azure Function. Configure the proxy to keep the function key server-side and preserve the browser's User-Agent. The existing Google sign-in controls button visibility in the UI. Access to the hosted proxy must be controlled separately because it returns the full filtered list.
