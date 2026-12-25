# Installing Expense Tracker on an iPhone

This Expo SDK 58 app is configured for the bundle identifier
`com.jimishgajjar.expensetracker` and the Expo project
`webhost466/expense-tracker`.

An installable iPhone IPA needs an Apple Developer Program team to sign an
internal distribution build. The connected Expo account currently has no Apple
team, so an IPA built without new signing access would not install.

Once an Apple Developer Program membership is available:

1. From `mobile/`, sign in to the Expo account that owns this project.
2. Run `npx eas-cli device:create` and open the registration link on the
   iPhone that will receive the app. Complete device registration before
   building.
3. Run `npx eas-cli build --platform ios --profile preview`. Complete the
   interactive Apple signing prompts in the CLI or Expo dashboard. Do not
   share Apple credentials in chat or commit them to this repository.
4. Download the resulting IPA from the EAS build page and install it on the
   registered iPhone using its install link or Expo Orbit.

## TestFlight, so nothing has to be reinstalled by hand

With the same paid membership, TestFlight installs and updates the app like the App Store does, and
does not need each iPhone to be registered first:

1. From `mobile/`, run `npx expo install --check` and accept the suggested updates, so the build uses
   the newest fixes for this Expo version. Open the app once in Expo Go to check it still works.
2. Run `npx eas-cli build --platform ios --profile production --auto-submit` and sign in to Apple when asked.
3. In App Store Connect, open TestFlight and add yourself and your household as internal testers.
4. Install Apple's TestFlight app on the iPhone and accept the invitation.

A TestFlight build works for 90 days; repeat step 2 for a new one. Notifications on the iPhone need this
kind of build (Expo Go cannot receive them). Allow EAS to create the push key when it asks.

The app asks for the camera and photos only when a receipt photo is added; the wording is in `app.json`.

For a development preview without an IPA, install Expo Go from the App Store (it runs the newest SDK, 58 at the time of writing), run
`npx expo start --go` in `mobile/`, and scan its QR code while the development
server is running.
