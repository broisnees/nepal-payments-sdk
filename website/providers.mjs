// One entry per gateway. Limits, hosts and statuses come from ../src/<gateway>.ts,
// so change both together. provider-page.mjs turns each entry into a guide.
const pfx = (name) => ({
  title: "Convert the .pfx file",
  text: "Your bank sends the private key as a `.pfx` file. The SDK needs PEM. Add `-legacy` to the first command if OpenSSL 3 reports an unsupported algorithm.",
  code: `openssl pkcs12 -in ${name}.pfx -nocerts -nodes | openssl pkcs8 -topk8 -nocrypt -out ${name.toLowerCase()}.key.pem`,
});
const formNote =
  "Send `action` to the browser and submit it as a form. Keep every value exactly as received, because the signature covers the text.";

export const providers = {
  esewa: {
    name: "eSewa",
    logo: ["esewa.svg", "esewa-white.svg", 130, 36],
    kind: "Wallet",
    signing: "HMAC-SHA256",
    proof: "Status API",
    summary:
      "Take eSewa wallet payments with ePay v2. Your server signs a form, the buyer pays on eSewa, and the status API confirms it.",
    diagram: [
      [0, 1, "Pay with eSewa"],
      [1, 1, "Reserve attempt, sign the form"],
      [1, 0, "action: post", 1],
      [0, 2, "Submit the signed form"],
      [2, 2, "Buyer logs in and pays"],
      [2, 0, "Redirect to your return URL", 1],
      [0, 1, "GET /return/ATTEMPT_ID"],
      [1, 2, "verify(): status API"],
      [2, 1, "COMPLETE + ref_id", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server signs `total_amount`, `transaction_uuid` and `product_code` with your secret key.",
      "The browser submits the form. The buyer logs in and pays on eSewa.",
      "eSewa redirects to your return URL with `?data=`, or to the failure URL with nothing added.",
      "Your server asks the status API using the total you stored. That answer decides the order.",
    ],
    credentials:
      "The sandbox needs no account. For live payments, apply at `merchant.esewa.com.np` and eSewa issues a product code and secret key.",
    env: [
      ["ESEWA_PRODUCT_CODE", "productCode", "Merchant code. `EPAYTEST` in sandbox."],
      ["ESEWA_SECRET_KEY", "secretKey", "Signing secret"],
    ],
    sandboxEnv: "ESEWA_PRODUCT_CODE=EPAYTEST\nESEWA_SECRET_KEY='8gBm/:&EnhH.1/q'",
    config: `    productCode: env.ESEWA_PRODUCT_CODE!,
    secretKey: env.ESEWA_SECRET_KEY!,`,
    configNote:
      "In sandbox mode, `esewa: true` is a shortcut for the public test merchant. Production mode refuses the test credentials.",
    checkoutNote: [
      "`amountPaisa` is the full amount charged, including tax and delivery. The SDK sends the separate tax and charge fields as `0`.",
      "Put the attempt ID in the path and leave out a query string, because eSewa appends `?data=`.",
      "Pass `failureUrl` if cancelled buyers should land on a different route. It defaults to the return URL.",
    ],
    action: `{
  "type": "post",
  "url": "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
  "fields": {
    "total_amount": "125.50",
    "transaction_uuid": "9f2c41d07be85a3310c4",
    "product_code": "EPAYTEST",
    "signature": "..."
  }
}`,
    actionNote: "Shortened. The real object also carries the amount, charge, URL and `signed_field_names` fields.",
    browser: formNote,
    verifyText:
      "eSewa sends nothing on failure, so the attempt ID in the path is how you find the receipt. You can ignore the `data` parameter: the SDK asks eSewa directly and compares the product code, attempt ID and total.",
    statuses: [
      ["COMPLETE", "Paid", "paid"],
      ["PENDING", "Started, not finished", "pending"],
      ["AMBIGUOUS", "Held at eSewa. Check again later.", "pending"],
      ["NOT_FOUND", "Never paid, session expired or a different total", "pending"],
      ["CANCELED", "Cancelled or reversed", "cancelled"],
      ["FULL_REFUND", "Refunded in full", "refunded"],
      ["Anything else, including PARTIAL_REFUND", "Needs a person", "review"],
    ],
    transaction: "`ref_id` from eSewa",
    login: [
      ["eSewa ID", "`9806800001` to `9806800005`"],
      ["Password", "`Nepal@123`"],
      ["Token", "`123456`"],
    ],
    sandbox: [
      "The sandbox login has a reCAPTCHA, so finish the payment by hand in a browser.",
      "Cancel once. The attempt should stay pending, and the order must stay open.",
      "Refresh the return URL after paying. There must still be one payment row.",
    ],
    problems: [
      ["`ES104 Invalid payload signature`", "The posted fields differ from the signed ones. `125.50` and `125.5` are different. Submit the action unchanged."],
      ["Every signature fails with the right key", "The key was stored as `8gBm/:&amp;EnhH.1/q`. Turn `&amp;` back into `&`."],
      ["`Duplicate transaction UUID`", "Reserve a new attempt for each click."],
      ["Still pending after paying", "eSewa answers `NOT_FOUND` when the total differs. Verify the original receipt."],
      ["`uat.esewa.com.np` does not resolve", "That host is gone. The SDK uses the `rc` hosts listed below."],
    ],
    goLive: [
      "Get the live product code and secret key from eSewa.",
      "Set `mode: \"production\"` and the two live variables.",
      "Pay a small real amount, refund it in the eSewa merchant portal, then confirm `verify()` returns `refunded`.",
    ],
    limits: [
      ["Attempt ID", "1 to 128 letters, digits or hyphens"],
      ["Amount", "Any positive whole number of paisa"],
      ["Return and failure URL", "HTTPS"],
    ],
    endpoints: [
      ["Checkout form", "rc-epay.esewa.com.np/api/epay/main/v2/form", "epay.esewa.com.np/api/epay/main/v2/form"],
      ["Status", "rc.esewa.com.np/api/epay/transaction/status/", "esewa.com.np/api/epay/transaction/status/"],
    ],
  },

  khalti: {
    name: "Khalti",
    logo: ["khalti.svg", null, 98, 40],
    kind: "Wallet",
    signing: "Secret key header",
    proof: "Lookup by `pidx`",
    summary:
      "Take Khalti and Khalti by IME payments. Khalti returns a payment link, and a lookup confirms the result.",
    diagram: [
      [0, 1, "Pay with Khalti"],
      [1, 1, "Reserve attempt"],
      [1, 2, "checkout(): initiate"],
      [2, 1, "pidx + payment link", 1],
      [1, 0, "action: redirect", 1],
      [0, 2, "Open the payment link"],
      [2, 2, "Buyer logs in and pays"],
      [2, 0, "Redirect to your return URL", 1],
      [0, 1, "GET /return/ATTEMPT_ID"],
      [1, 2, "verify(): lookup by pidx"],
      [2, 1, "Completed + transaction ID", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server asks Khalti for a payment link. The answer includes a `pidx`, which goes in the receipt.",
      "The browser opens the link and the buyer pays.",
      "Khalti redirects to your return URL with `pidx`, `status` and other fields.",
      "Your server looks the payment up using the `pidx` you stored. That answer decides the order.",
    ],
    credentials:
      "Sign up at `test-admin.khalti.com` for a test merchant (signup OTP `987654`) and copy the secret key. Live keys come from `admin.khalti.com`.",
    env: [
      ["KHALTI_SECRET_KEY", "secretKey", "Secret key without the `Key` prefix"],
      ["KHALTI_WEBSITE_URL", "websiteUrl", "Your HTTPS site address"],
    ],
    sandboxEnv: "KHALTI_SECRET_KEY=\nKHALTI_WEBSITE_URL=https://shop.example",
    config: `    secretKey: env.KHALTI_SECRET_KEY!,
    websiteUrl: env.KHALTI_WEBSITE_URL!,`,
    configNote: "Test keys and live keys belong to separate Khalti hosts. The mode picks the host.",
    checkoutNote: [
      "The minimum is 1000 paisa (NPR 10).",
      "This call contacts Khalti, so it can throw a `gateway` error. Do not repeat it for the same attempt after a timeout.",
      "`description` is optional and shows as the order name.",
    ],
    action: `{
  "type": "redirect",
  "url": "https://test-pay.khalti.com/?pidx=bZQLD9wRVWo4CdESSfuSsB"
}`,
    actionNote: "The SDK rejects a link that points anywhere except Khalti's own checkout host.",
    browser: "Send `action` to the browser and open its URL. Save the receipt first, because it holds the `pidx`.",
    verifyText:
      "Load the receipt by the attempt ID in your path. Never use the `pidx` or `status` from the query string, because anyone can edit them.",
    statuses: [
      ["Completed", "Paid", "paid"],
      ["Initiated", "The buyer has not paid yet", "pending"],
      ["Pending", "In progress. Check again later.", "pending"],
      ["Expired", "The link timed out", "expired"],
      ["User canceled", "The buyer cancelled", "cancelled"],
      ["Refunded", "Refunded in full", "refunded"],
      ["Anything else, including Partially Refunded", "Needs a person", "review"],
    ],
    transaction: "`transaction_id` from Khalti",
    login: [
      ["Khalti ID", "`9800000000` to `9800000005`"],
      ["MPIN", "`1111`"],
      ["OTP", "`987654`"],
    ],
    sandbox: [
      "The sandbox supports the wallet only. Bank and card options are not available.",
      "Use an amount between NPR 10 and NPR 200. Khalti can answer `Fee not found` outside that range.",
      "Cancel once and check for `cancelled`. Then put a different `pidx` in the return URL and check that nothing changes.",
    ],
    problems: [
      ["checkout throws `gateway`", "Usually a key from the other environment. Check the mode and the key together."],
      ["Live payments above NPR 200 fail", "New merchants are capped until Khalti finishes KYC."],
      ["A sandbox payment stays `Pending`", "Start again with a new attempt."],
      ["The link stopped working", "Links expire. The old attempt verifies as `expired`, so reserve a new one."],
    ],
    goLive: [
      "Finish Khalti's KYC and contract to lift the NPR 200 cap.",
      "Set `mode: \"production\"` and the live secret key.",
      "Set `KHALTI_WEBSITE_URL` to your registered domain.",
    ],
    limits: [
      ["Attempt ID", "1 to 128 letters, digits or hyphens"],
      ["Amount", "1000 paisa or more"],
      ["Return URL", "HTTPS"],
    ],
    endpoints: [
      ["Initiate and lookup", "dev.khalti.com/api/v2/epayment/", "khalti.com/api/v2/epayment/"],
      ["Payment page", "test-pay.khalti.com", "pay.khalti.com"],
    ],
  },

  fonepay: {
    name: "Fonepay",
    logo: ["fonepay.png", "fonepay-white.png", 111, 34],
    kind: "Bank apps",
    signing: "HMAC-SHA512",
    proof: "`txnVerification`",
    summary:
      "Take payments from bank apps on the Fonepay network. Choose web checkout, a Dynamic QR for one order, or a Static QR for a counter.",
    diagram: [
      [0, 1, "Pay with Fonepay"],
      [1, 1, "Reserve attempt, sign the link"],
      [1, 0, "action: redirect", 1],
      [0, 2, "Open the signed link"],
      [2, 2, "Buyer pays from a bank app"],
      [2, 0, "Redirect to your return URL", 1],
      [0, 1, "GET /return/ATTEMPT_ID"],
      [1, 2, "verify(): txnVerification"],
      [2, 1, "success + trace ID", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server signs the payment details into a link.",
      "The browser opens it and the buyer pays from a bank app.",
      "Fonepay redirects to your return URL with `PRN` and other fields.",
      "Your server calls transaction verification with your panel login. That answer decides the order.",
    ],
    credentials:
      "Your acquiring bank issues the merchant code, secret key and merchant panel login. Verification and QR both need the panel login, so ask the bank to enable API access for it.",
    env: [
      ["FONEPAY_MERCHANT_CODE", "merchantCode", "Merchant code (PID)"],
      ["FONEPAY_SECRET_KEY", "secretKey", "Signing secret"],
      ["FONEPAY_USERNAME", "username", "Merchant panel user"],
      ["FONEPAY_PASSWORD", "password", "Merchant panel password"],
    ],
    sandboxEnv: "FONEPAY_MERCHANT_CODE=\nFONEPAY_SECRET_KEY=\nFONEPAY_USERNAME=\nFONEPAY_PASSWORD=",
    config: `    merchantCode: env.FONEPAY_MERCHANT_CODE!,
    secretKey: env.FONEPAY_SECRET_KEY!,
    username: env.FONEPAY_USERNAME!,
    password: env.FONEPAY_PASSWORD!,`,
    configNote:
      "If your bank gives you another test path, set `sandboxVerificationUrl`. It must stay on `dev-merchantapi.fonepay.com`.",
    checkoutNote: [
      "The attempt ID must be 3 to 25 characters. A UUID is too long.",
      "Keep the return URL within 150 characters, with no commas.",
      "The SDK writes the date in Nepal time, which Fonepay requires.",
    ],
    action: `{
  "type": "redirect",
  "url": "https://dev-clientapi.fonepay.com/api/merchantRequest?PID=...&PRN=...&DV=..."
}`,
    browser: "Send `action` to the browser and open its URL. Do not rebuild or re-encode the link.",
    verifyText:
      "Load the receipt by the attempt ID in your path. The SDK compares the merchant code, reference and requested amount with Fonepay's answer.",
    statuses: [
      ["success", "Paid", "paid"],
      ["pending", "In progress. Check again later.", "pending"],
      ["failed", "The payment failed", "failed"],
      ["Anything else", "Needs a person", "review"],
    ],
    transaction: "`fonepayTraceId` from Fonepay",
    sandbox: [
      "Ask your bank for a test bank app that can scan Fonepay codes.",
      "Test web checkout, Dynamic QR and Static QR separately. Your bank enables each one.",
      "Fonepay's development merchant API may need your server's IP approved first.",
    ],
    problems: [
      ["`Duplicate PRN`", "Reserve a new attempt for each click."],
      ["Checkout works but verify throws `gateway`", "The panel login has no access to transaction verification, or the host has not been opened to your server."],
      ["checkout throws `input` about the reference", "Use the 20-character ID from `reserveAttempt`."],
      ["QR paid but the result is `review`", "The QR status had no amount and the second lookup had not succeeded yet. Verify again before acting."],
    ],
    goLive: [
      "Get the live merchant code, secret key and panel login from your bank.",
      "Confirm the live verification host with Fonepay.",
      "Set `mode: \"production\"` and make one small payment for each flow you use.",
    ],
    limits: [
      ["Attempt ID", "3 to 25 characters for web checkout, up to 25 for QR"],
      ["Description", "Up to 160 characters for web checkout, 25 for Dynamic QR. No commas."],
      ["Return URL", "HTTPS, up to 150 characters, no commas"],
      ["Merchant code", "Up to 15 characters for QR"],
    ],
    endpoints: [
      ["Web checkout", "dev-clientapi.fonepay.com", "clientapi.fonepay.com"],
      ["Verification, Static QR", "dev-merchantapi.fonepay.com", "merchantapi.fonepay.com"],
      ["Dynamic QR", "uat-new-merchant-api.fonepay.com", "merchantapi.fonepay.com"],
    ],
    extra: [
      {
        title: "Fonepay Dynamic QR",
        intro:
          "A Dynamic QR carries a fixed total for one order. The buyer scans it on your page or at the counter, so there is no return URL.",
        file: "fonepay-qr.ts",
        code: `import { payments } from "./payments.ts";
import { reserveAttempt, saveReceipt } from "./store.ts";

export async function startFonepayQR(userId: string, orderId: string) {
  const attempt = await reserveAttempt(userId, orderId, "fonepay");
  if (!attempt) throw new Error("Order is not payable");

  const { receipt, action } = await payments.checkout({
    provider: "fonepay",
    flow: "dynamic-qr",
    attemptId: attempt.id,
    amountPaisa: attempt.amountPaisa,
    description: "Tea order",
  });
  await saveReceipt(receipt);
  return action; // { type: "qr", text }
}`,
        after:
          "Draw `action.text` with the [QR helper](/docs/checkout/#show-a-qr-code), then [poll your server](/docs/pending/#qr-screens) while the code is on screen. `verify()` works the same way. If the QR status leaves out the amount, the SDK makes a second lookup and requires both trace IDs to match.",
      },
      {
        title: "Fonepay Static QR",
        intro:
          "A Static QR is one reusable code for a counter. The buyer types the amount. This flow is experimental: I have tested it with simulated responses only, so ask your bank to confirm access to `thirdPartyStaticQrDownload` first.",
        file: "fonepay-counter.ts",
        code: `import { payments } from "./payments.ts";

const { action } = await payments.staticQR({
  provider: "fonepay",
  prn: "COUNTER-01", // 1 to 25 letters, digits or hyphens
});
console.log(action.text);`,
        after:
          "Run it once per counter and store the text. Scan the code and check the merchant name before printing. Many buyers pay the same code, so there is no receipt to verify. Match each credit in your merchant report by amount and transaction ID.",
      },
    ],
  },

  connectips: {
    name: "connectIPS",
    logo: ["connectips.png", null, 86, 56, true],
    kind: "Bank transfer",
    signing: "RSA-SHA256",
    proof: "`validatetxn`",
    summary:
      "Debit a buyer's bank account directly through NCHL. Your server signs a form with an RSA key and validates the transaction.",
    diagram: [
      [0, 1, "Pay with connectIPS"],
      [1, 1, "Reserve attempt, sign the token"],
      [1, 0, "action: post", 1],
      [0, 2, "Submit the signed form"],
      [2, 2, "Buyer logs in and approves"],
      [2, 0, "Redirect to registered URL", 1],
      [0, 1, "GET /return?TXNID=..."],
      [1, 2, "verify(): validatetxn"],
      [2, 1, "SUCCESS", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server signs the payment details with your RSA key.",
      "The browser submits the form. The buyer logs in and approves the debit.",
      "connectIPS redirects to the URL registered for your account and adds `TXNID`.",
      "Your server calls `validatetxn`. That answer decides the order.",
    ],
    credentials:
      "Apply through your bank. NCHL issues the merchant ID, app ID, app name, app password and a `.pfx` key file. Give them your success and failure URLs at the same time.",
    env: [
      ["CONNECTIPS_MERCHANT_ID", "merchantId", "A number"],
      ["CONNECTIPS_APP_ID", "appId", "Up to 15 characters"],
      ["CONNECTIPS_APP_NAME", "appName", "Up to 30 characters"],
      ["CONNECTIPS_APP_PASSWORD", "password", "Used for validation"],
      ["CONNECTIPS_PRIVATE_KEY_PEM", "privateKeyPem", "RSA key, 2048 bits or more"],
    ],
    sandboxEnv:
      'CONNECTIPS_MERCHANT_ID=\nCONNECTIPS_APP_ID=\nCONNECTIPS_APP_NAME=\nCONNECTIPS_APP_PASSWORD=\nCONNECTIPS_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"',
    setup: pfx("CREDITOR"),
    config: `    merchantId: Number(env.CONNECTIPS_MERCHANT_ID),
    appId: env.CONNECTIPS_APP_ID!,
    appName: env.CONNECTIPS_APP_NAME!,
    password: env.CONNECTIPS_APP_PASSWORD!,
    privateKeyPem: env.CONNECTIPS_PRIVATE_KEY_PEM!,`,
    configNote: "The key is read once here. A wrong or short key throws at startup, before a buyer sees it.",
    returnUrl: '"https://shop.example/return"',
    checkoutNote: [
      "The attempt ID can be 20 characters at most. A UUID is too long.",
      "`returnUrl` is checked but not sent. connectIPS always uses the URLs registered with NCHL.",
      "The description can be 50 characters, without commas or equals signs.",
    ],
    action: `{
  "type": "post",
  "url": "https://uat.connectips.com/connectipswebgw/loginpage",
  "fields": {
    "MERCHANTID": "123",
    "TXNID": "9f2c41d07be85a3310c4",
    "TXNAMT": "12550",
    "TOKEN": "..."
  }
}`,
    actionNote: "Shortened. connectIPS takes the amount in paisa.",
    browser: formNote,
    verifyArg: "TXNID",
    verifyText:
      "Your registered URL is fixed, so take `TXNID` from the query and use it only to find the receipt. The [connectIPS return route](/docs/callbacks/#connectips-return) shows this. The SDK compares the merchant, app, reference and exact amount.",
    statuses: [
      ["SUCCESS", "Paid", "paid"],
      ["FAILED", "The payment failed", "failed"],
      ["ERROR", "No finished transaction found yet", "pending"],
      ["Anything else", "Needs a person", "review"],
    ],
    transaction: "Your own attempt ID, because the validation response has no separate one",
    sandbox: [
      "Request test credentials and a test `.pfx` from connectIPS support through your bank. The buyer login comes with them.",
      "Test the success URL and the failure URL. Both must find the same attempt.",
      "Open the return URL twice and check for one payment row.",
    ],
    problems: [
      ["`403` after the OTP", "Your success and failure URLs are not registered with NCHL yet."],
      ["Session expired inside a mobile app", "Allow third-party cookies in the WebView."],
      ["Validation keeps answering `ERROR`", "Check the app ID, app password and certificate registration with your bank."],
      ["createPayments throws about the key", "Convert the `.pfx` as shown above and keep the line breaks in the variable."],
    ],
    goLive: [
      "Get the live app and `.pfx` through your bank.",
      "Register the live success and failure URLs.",
      "Set `mode: \"production\"` and replace all five variables.",
    ],
    limits: [
      ["Attempt ID", "Up to 20 letters, digits or hyphens"],
      ["Description", "Up to 50 characters. No commas or equals signs."],
      ["App ID and name", "Up to 15 and 30 characters"],
    ],
    endpoints: [
      ["Login page and validation", "uat.connectips.com", "login.connectips.com"],
    ],
  },

  cybersource: {
    name: "CyberSource",
    logo: ["cybersource.png", null, 165, 41, true],
    kind: "Cards",
    signing: "HMAC-SHA256",
    proof: "Signed response",
    summary:
      "Take cards through a Nepali bank with CyberSource Secure Acceptance. The buyer enters the card on CyberSource, and a signed response confirms it.",
    diagram: [
      [0, 1, "Pay by card"],
      [1, 1, "Reserve attempt, sign the form"],
      [1, 0, "action: post", 1],
      [0, 2, "Submit the signed form"],
      [2, 2, "Card details and 3-D Secure"],
      [2, 1, "Signed POST to your callback"],
      [1, 1, "verify(): check the signature"],
      [1, 1, "Record payment, fulfil once"],
      [2, 0, "Signed POST via the browser", 1],
      [0, 1, "POST /return/ATTEMPT_ID"],
    ],
    flow: [
      "Your server signs every form field, including the billing address.",
      "The browser submits the form. The buyer enters the card on CyberSource.",
      "CyberSource sends a signed result to your Merchant POST URL and to your return URL.",
      "Your server checks the signature and compares the fields with the receipt. That decides the order.",
    ],
    credentials:
      "This works with an existing Secure Acceptance Hosted Checkout profile that sells in NPR. In Business Center, open Secure Acceptance Settings, pick the profile and create a key under Security. CyberSource is moving merchants to Unified Checkout, which this SDK does not support, so confirm the timeline with your bank.",
    env: [
      ["CYBERSOURCE_PROFILE_ID", "profileId", "Secure Acceptance profile"],
      ["CYBERSOURCE_ACCESS_KEY", "accessKey", "Access key for the profile"],
      ["CYBERSOURCE_SECRET_KEY", "secretKey", "Signing secret for the profile"],
    ],
    sandboxEnv: "CYBERSOURCE_PROFILE_ID=\nCYBERSOURCE_ACCESS_KEY=\nCYBERSOURCE_SECRET_KEY=",
    config: `    profileId: env.CYBERSOURCE_PROFILE_ID!,
    accessKey: env.CYBERSOURCE_ACCESS_KEY!,
    secretKey: env.CYBERSOURCE_SECRET_KEY!,`,
    configNote: "REST API keys use another protocol and do not work here.",
    billing: true,
    checkoutNote: [
      "Collect all five billing fields on your site. Commas are not allowed, so join address parts with spaces.",
      "The country is always `NP` and the currency is always `NPR`.",
      "Never ask for the card number on your own page. Do not log the form, since it holds personal details.",
    ],
    action: `{
  "type": "post",
  "url": "https://testsecureacceptance.cybersource.com/pay",
  "fields": {
    "transaction_type": "sale",
    "reference_number": "9f2c41d07be85a3310c4",
    "amount": "125.50",
    "currency": "NPR",
    "signature": "..."
  }
}`,
    actionNote: "Shortened. The real object holds 20 or so signed fields.",
    browser: formNote,
    verifyArg: "signedFields",
    verifyText:
      "There is no status lookup, so `verify()` needs the POST fields as its second argument. The [CyberSource route](/docs/callbacks/#cybersource-notification) reads them safely. The SDK checks the signature, profile, reference, currency, requested amount and authorized amount.",
    statuses: [
      ["ACCEPT", "Paid", "paid"],
      ["DECLINE", "The card was declined", "failed"],
      ["CANCEL", "The buyer cancelled", "cancelled"],
      ["REVIEW, ERROR or anything else", "Check Business Center", "review"],
    ],
    transaction: "`transaction_id` from CyberSource",
    login: [
      ["Visa", "`4111111111111111`"],
      ["Mastercard", "`5555555555554444`"],
      ["Expiry", "Any future date"],
    ],
    sandbox: [
      "Set the Merchant POST URL under Profile, then Notifications. It must be a public HTTPS address.",
      "Test an accepted card and a cancelled one.",
      "Change one field in a captured POST and send it again. `verify()` must throw `mismatch`.",
    ],
    problems: [
      ["The hosted page rejects the form", "Check the server clock. The signature includes the UTC time."],
      ["Reason code `104`", "The attempt ID was used in the last 15 minutes. Reserve a new one."],
      ["verify throws `mismatch`", "A body parser changed a value, or the secret belongs to another profile."],
      ["The return route answers `403`", "CSRF middleware blocked the cross-site POST. Exempt this route. The signature protects it."],
      ["No result arrived", "Look the payment up in Business Center, then settle it by hand."],
    ],
    goLive: [
      "Create live keys and set `mode: \"production\"`. Keys expire after two years, so add a reminder.",
      "Set the live Merchant POST URL.",
      "Ask the bank to enable NPR and 3-D Secure for each card type.",
    ],
    limits: [
      ["Attempt ID", "Up to 50 characters"],
      ["Billing", "All five fields, no commas"],
      ["Return URL", "HTTPS, no commas"],
    ],
    endpoints: [
      ["Hosted checkout", "testsecureacceptance.cybersource.com/pay", "secureacceptance.cybersource.com/pay"],
    ],
  },

  npx: {
    name: "NPX",
    logo: ["nps.png", "nps-white.png", 91, 40],
    kind: "Banks, wallets and cards",
    signing: "HMAC-SHA512",
    proof: "`CheckTransactionStatus`",
    summary:
      "Reach many banks and wallets through one contract with Nepal Payment Solution's OnePG. The buyer picks how to pay on their page.",
    diagram: [
      [0, 1, "Pay with NPX"],
      [1, 1, "Reserve attempt"],
      [1, 2, "checkout(): GetProcessId"],
      [2, 1, "ProcessId", 1],
      [1, 0, "action: post", 1],
      [0, 2, "Submit the multipart form"],
      [2, 2, "Buyer picks a bank and pays"],
      [2, 1, "Notification: MerchantTxnId"],
      [2, 0, "Redirect to your return URL", 1],
      [1, 2, "verify(): CheckTransactionStatus"],
      [2, 1, "Success + reference", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server requests a `ProcessId`, which goes in the receipt.",
      "The browser submits a multipart form. The buyer picks a bank or wallet.",
      "NPX calls your notification URL and sends the buyer to your return URL. Neither message is signed.",
      "Your server calls `CheckTransactionStatus`. That answer decides the order.",
    ],
    credentials:
      "Nepal Payment Solution issues the merchant ID, merchant name, API login and secret key after you sign the OnePG agreement. Register your notification URL with them during onboarding.",
    env: [
      ["NPX_MERCHANT_ID", "merchantId", "Merchant ID"],
      ["NPX_MERCHANT_NAME", "merchantName", "Merchant name as registered"],
      ["NPX_USERNAME", "username", "API user"],
      ["NPX_PASSWORD", "password", "API password"],
      ["NPX_SECRET_KEY", "secretKey", "Signing secret"],
    ],
    sandboxEnv: "NPX_MERCHANT_ID=\nNPX_MERCHANT_NAME=\nNPX_USERNAME=\nNPX_PASSWORD=\nNPX_SECRET_KEY=",
    config: `    merchantId: env.NPX_MERCHANT_ID!,
    merchantName: env.NPX_MERCHANT_NAME!,
    username: env.NPX_USERNAME!,
    password: env.NPX_PASSWORD!,
    secretKey: env.NPX_SECRET_KEY!,`,
    configNote: "None of these values may contain a comma.",
    checkoutNote: [
      "This call contacts NPX, so it can throw a `gateway` error. Do not repeat it for the same attempt after a timeout.",
      "The description is not sent to NPX.",
      "Confirm the reference length limit in your onboarding document.",
    ],
    action: `{
  "type": "post",
  "url": "https://gatewaysandbox.nepalpayment.com/Payment/Index",
  "enctype": "multipart/form-data",
  "fields": {
    "MerchantId": "...",
    "Amount": "125.50",
    "MerchantTxnId": "9f2c41d07be85a3310c4",
    "ProcessId": "...",
    "ResponseUrl": "https://shop.example/return/9f2c41d07be85a3310c4"
  }
}`,
    browser:
      "Send `action` to the browser and submit it as a form. NPX requires `multipart/form-data`, so set the form's encoding from `action.enctype`.",
    verifyText:
      "Run the same check from the return URL and the notification URL. Both only carry `MerchantTxnId`. The SDK compares the process, reference, currency and amount.",
    statuses: [
      ["Success", "Paid", "paid"],
      ["Pending", "In progress. Check again later.", "pending"],
      ["Fail", "The payment failed", "failed"],
      ["Anything else", "Needs a person", "review"],
    ],
    transaction: "`GatewayReferenceNo` from NPX",
    sandbox: [
      "NPX provides sandbox credentials and test logins during onboarding.",
      "Send the notification before the redirect, then send it again. There must be one payment row.",
      "Check in the browser's network panel that the form is sent as multipart.",
    ],
    problems: [
      ["The gateway page shows an error", "The form was sent with the default encoding. Set `form.enctype`."],
      ["verify throws `gateway` just after checkout", "NPX reports an error until the buyer picks a bank. Keep the attempt open and check later."],
      ["The amount in the report is different", "NPX lists its service charge separately from your total."],
      ["Notifications keep repeating", "Reply `received` after storing a final result, and `already received` for repeats."],
    ],
    goLive: [
      "Set `mode: \"production\"` and the live credentials.",
      "Compare the live hosts below with your onboarding document.",
      "Register the live notification URL.",
    ],
    limits: [
      ["Attempt ID", "1 to 128 characters in the SDK. NPX may set a lower limit."],
      ["Form encoding", "`multipart/form-data`"],
      ["Return URL", "HTTPS"],
    ],
    endpoints: [
      ["API", "apisandbox.nepalpayment.com", "apigateway.nepalpayment.com"],
      ["Payment page", "gatewaysandbox.nepalpayment.com", "gateway.nepalpayment.com"],
    ],
  },

  nepalpay: {
    name: "NEPALPAY QR",
    logo: ["nepalpay.png", null, 96, 52, true],
    kind: "Bank apps",
    signing: "RSA-SHA256",
    proof: "`merchanttxnreport`",
    summary:
      "Show a national QR that any NEPALPAY QR bank or wallet app can scan. Use Dynamic QR for one order or Static QR for a counter.",
    diagram: [
      [0, 1, "Pay by QR"],
      [1, 1, "Reserve attempt, sign the token"],
      [1, 2, "checkout(): generateQR"],
      [2, 1, "QR + validationTraceId", 1],
      [1, 0, "action: qr", 1],
      [0, 0, "Show the QR"],
      [2, 2, "Buyer scans and pays"],
      [0, 1, "Ask for the status"],
      [1, 2, "verify(): transaction report"],
      [2, 1, "Settled debit", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server signs a token and requests a QR for the order total.",
      "The receipt keeps the `validationTraceId`. The browser shows the QR.",
      "The buyer scans it and pays in their own app. Nothing returns to your site.",
      "Your page asks your server for the status, and your server reads the transaction report. That answer decides the order.",
    ],
    credentials:
      "Enrol through your bank, or contact NCHL at `businesssupport@nchl.com.np` for dynamic QR. NCHL issues the acquirer ID, merchant ID, NPI user and an `NPI.pfx` key file. There are no public test credentials.",
    env: [
      ["NEPALPAY_ACQUIRER_ID", "acquirerId", "Your bank's ID"],
      ["NEPALPAY_MERCHANT_ID", "merchantId", "Merchant ID"],
      ["NEPALPAY_MERCHANT_NAME", "merchantName", "Must match the enrolled name"],
      ["NEPALPAY_MCC", "merchantCategoryCode", "Category code, a whole number"],
      ["NEPALPAY_MERCHANT_CITY", "merchantCity", "Registered city"],
      ["NEPALPAY_MERCHANT_POSTAL_CODE", "merchantPostalCode", "Registered postal code"],
      ["NEPALPAY_STORE_LABEL", "storeLabel", "Outlet"],
      ["NEPALPAY_TERMINAL_LABEL", "terminalLabel", "Counter"],
      ["NEPALPAY_USERNAME", "username", "NPI user"],
      ["NEPALPAY_PASSWORD", "password", "NPI password"],
      ["NEPALPAY_PRIVATE_KEY_PEM", "privateKeyPem", "RSA key, 2048 bits or more"],
    ],
    setup: pfx("NPI"),
    config: `    acquirerId: env.NEPALPAY_ACQUIRER_ID!,
    merchantId: env.NEPALPAY_MERCHANT_ID!,
    merchantName: env.NEPALPAY_MERCHANT_NAME!,
    merchantCategoryCode: Number(env.NEPALPAY_MCC),
    merchantCity: env.NEPALPAY_MERCHANT_CITY!,
    merchantPostalCode: env.NEPALPAY_MERCHANT_POSTAL_CODE!,
    storeLabel: env.NEPALPAY_STORE_LABEL!,
    terminalLabel: env.NEPALPAY_TERMINAL_LABEL!,
    username: env.NEPALPAY_USERNAME!,
    password: env.NEPALPAY_PASSWORD!,
    privateKeyPem: env.NEPALPAY_PRIVATE_KEY_PEM!,`,
    configNote: "All eleven values are required. NCHL rejects a merchant name that differs from the enrolment.",
    checkoutTitle: "NEPALPAY Dynamic QR",
    returnUrl: null,
    checkoutNote: [
      "The attempt ID becomes the bill number and can be 25 characters at most.",
      "There is no return URL, because the buyer stays in their own app.",
      "Save the receipt before showing the QR. Without its trace ID, only a report by date can find the payment.",
    ],
    action: `{
  "type": "qr",
  "text": "000201010212...",
  "imageBase64": "iVBORw0KGgo..."
}`,
    actionNote: "`imageBase64` is a PNG. NCHL may leave it out, so be ready to draw `text` yourself.",
    browser: "",
    verifyTitle: "Verify while the QR is on screen",
    verifyText:
      "[Ask your server for the status](/docs/pending/#qr-screens) every 3 to 5 seconds and stop when it changes. One QR can have several report rows, because a buyer can try again after a failed scan. The SDK checks the bill number, bank, amount and trace ID on the row that was debited.",
    statuses: [
      ["One debit `000` with credit `000`", "Paid and credited", "paid"],
      ["No rows, or only failed debits", "Not paid yet", "pending"],
      ["Debit `000`, credit anything else", "Money left the buyer, credit not confirmed", "review"],
      ["Two successful debits", "Paid twice", "review"],
      ["A refund row", "Check the merchant report", "review"],
    ],
    transaction: "`nQrTxnId` from the report",
    sandbox: [
      "Scan with a test bank app from your bank that supports NEPALPAY QR.",
      "Check that the app shows the right merchant name and total before paying.",
      "Close the page after paying. The [pending payment job](/docs/pending/) should settle the order.",
    ],
    problems: [
      ["checkout throws `gateway`", "Check the merchant name first, then the NPI login and key."],
      ["Paid, but the result is `review`", "Some banks defer the credit. Confirm it in the merchant report, then settle by hand."],
      ["The buyer paid after closing the page", "The scheduled job finds it by trace ID."],
    ],
    goLive: [
      "Get the live IDs, NPI user and `.pfx` through your bank.",
      "Set `mode: \"production\"` and keep the pending payment job running.",
      "Ask your bank how refunds and deferred credits appear in the report.",
    ],
    limits: [
      ["Attempt ID or bill number", "Up to 25 letters, digits or hyphens"],
      ["Description", "Up to 25 characters"],
      ["IDs and user", "No commas"],
    ],
    endpoints: [["QR and report", "devopennpi.connectips.com", "opennpi.connectips.com"]],
    extra: [
      {
        title: "NEPALPAY Static QR",
        intro:
          "A Static QR is one reusable code for a counter. The buyer types the amount. Ask your bank to enable static generation first.",
        file: "nepalpay-counter.ts",
        code: `import { payments } from "./payments.ts";

const { action, validationTraceId } = await payments.staticQR({
  provider: "nepalpay",
  billNumber: "STORE-01", // 1 to 25 letters, digits or hyphens
  description: "Main counter",
});
console.log(validationTraceId, action.text);`,
        after:
          "Run it once per counter and store both values. Scan the code and check the merchant name before printing. Many buyers pay the same code, so there is no receipt to verify. Match each credit in your merchant report by amount and transaction ID.",
      },
    ],
  },

  hamropay: {
    name: "Hamro Pay",
    logo: ["hamropay.svg", null, 48, 48],
    kind: "Wallet",
    signing: "HMAC-SHA512",
    proof: "Transaction lookup",
    summary:
      "Take payments from the Hamro Pay wallet. Your server creates a session, the browser submits a signed form, and a lookup confirms the payment.",
    diagram: [
      [0, 1, "Pay with Hamro Pay"],
      [1, 1, "Reserve attempt"],
      [1, 2, "checkout(): create session"],
      [2, 1, "sessionId", 1],
      [1, 0, "action: post", 1],
      [0, 2, "Submit the signed form"],
      [2, 2, "Buyer approves in Hamro Pay"],
      [2, 0, "Redirect to your return URL", 1],
      [0, 1, "GET /return/ATTEMPT_ID"],
      [1, 2, "verify(): transaction lookup"],
      [2, 1, "COMPLETED + tracking ID", 1],
      [1, 1, "Record payment, fulfil once"],
    ],
    flow: [
      "Your server creates a session with the amount. The session ID goes in the receipt.",
      "The browser submits a signed form and the buyer approves the payment.",
      "Hamro Pay redirects to your return URL with `MerchantTxnId`.",
      "Your server looks the transaction up. That answer decides the order.",
    ],
    credentials:
      "Sign up for a test merchant at `pay-sandbox.hamropatro.com` (signup OTP `000000`) and copy the values under Client Credentials. For production, also ask Hamro Pay for the live gateway URL.",
    env: [
      ["HAMROPAY_MERCHANT_ID", "merchantId", "Merchant ID"],
      ["HAMROPAY_CLIENT_ID", "clientId", "Client ID"],
      ["HAMROPAY_CLIENT_API_KEY", "apiKey", "API key"],
      ["HAMROPAY_CLIENT_SECRET", "clientSecret", "Signing secret"],
      ["HAMROPAY_GATEWAY_URL", "gatewayUrl", "Production only. Live checkout address."],
    ],
    sandboxEnv:
      "HAMROPAY_MERCHANT_ID=\nHAMROPAY_CLIENT_ID=\nHAMROPAY_CLIENT_API_KEY=\nHAMROPAY_CLIENT_SECRET=",
    config: `    merchantId: env.HAMROPAY_MERCHANT_ID!,
    clientId: env.HAMROPAY_CLIENT_ID!,
    apiKey: env.HAMROPAY_CLIENT_API_KEY!,
    clientSecret: env.HAMROPAY_CLIENT_SECRET!,
    gatewayUrl: env.HAMROPAY_GATEWAY_URL,`,
    configNote: "The sandbox gateway address is built in. In production the SDK refuses to start without `gatewayUrl`.",
    checkoutNote: [
      "The attempt ID can be 25 characters at most. A UUID is too long.",
      "Hamro Pay accepts NPR 10 to NPR 50,000 per payment, from wallets that have finished KYC.",
      "Submit the form right away. A session lasts about 10 minutes.",
    ],
    action: `{
  "type": "post",
  "url": "https://uat-checkout-pay.hamropatro.com/api/checkout",
  "fields": {
    "merchant_id": "...",
    "session_id": "...",
    "merchant_transaction_id": "9f2c41d07be85a3310c4",
    "remarks": "...",
    "token": "..."
  }
}`,
    browser: formNote,
    verifyText:
      "The redirect proves nothing by itself. The SDK looks up the attempt and compares the amount, which Hamro Pay reports in rupees. If you set a webhook in their portal, use it only as a signal to run this same check.",
    statuses: [
      ["COMPLETED", "Paid", "paid"],
      ["NOT_INITIATED", "The buyer has not started", "pending"],
      ["PENDING or PROCESSING", "In progress. Check again later.", "pending"],
      ["FAILED", "The payment failed", "failed"],
      ["Anything else", "Needs a person", "review"],
    ],
    transaction: "`trackingId` from Hamro Pay, or your attempt ID when it is empty",
    login: [
      ["Hamro Pay number", "`9841414141`"],
      ["T-PIN", "`0000`"],
    ],
    sandbox: [
      "Pay once, then open the return URL again and check for one payment row.",
      "Leave a session open for more than 10 minutes, then verify it before starting a new attempt.",
    ],
    problems: [
      ["Production throws `input` at startup", "Set `HAMROPAY_GATEWAY_URL`. The live address is not public, so ask Hamro Pay."],
      ["checkout timed out", "The session may exist. Verify the attempt, then reserve a new one."],
      ["A live payment is refused", "Check the NPR 10 to NPR 50,000 range and the buyer's KYC."],
    ],
    goLive: [
      "Get the live credentials and gateway URL from Hamro Pay.",
      "Set `mode: \"production\"` and all five variables.",
      "Make one small payment and verify it.",
    ],
    limits: [
      ["Attempt ID", "Up to 25 letters, digits or hyphens"],
      ["Description", "Up to 250 characters"],
      ["Return URL", "HTTPS"],
    ],
    endpoints: [
      ["API", "uat-payclient.hamropatro.com", "payclient.hamropatro.com"],
      ["Checkout form", "uat-checkout-pay.hamropatro.com/api/checkout", "Issued by Hamro Pay"],
    ],
  },

  getpay: {
    name: "GetPay",
    logo: ["getpay.png", "getpay-white.png", 124, 32],
    kind: "Cards",
    signing: "SHA-256 token",
    proof: "Manual review",
    summary:
      "Take cards through NCHL's GetPay checkout, which banks such as NMB and Global IME issue. Each successful payment needs a check in your merchant portal.",
    diagram: [
      [0, 1, "Pay by card"],
      [1, 1, "Reserve attempt"],
      [1, 0, "action: getpay", 1],
      [0, 0, "new GetPay(options)"],
      [0, 2, "Card details and 3-D Secure"],
      [2, 0, "Return page with a token", 1],
      [0, 1, "POST the token"],
      [1, 2, "verify(): merchant-status"],
      [2, 1, "SUCCESS", 1],
      [1, 1, "Hold for manual review"],
    ],
    flow: [
      "Your server returns the options for GetPay's browser library.",
      "Your checkout page starts the library. Your payment page shows the card form.",
      "GetPay sends the buyer to your return page with a token, and that page posts it to your server.",
      "Your server checks the token and the transaction. A success returns `review`, and you confirm it in the portal.",
    ],
    credentials:
      "Only your bank issues these. It also registers your domain with NCHL and gives you the address of the browser library. The card form does not work on `localhost` or an unregistered domain.",
    env: [
      ["GETPAY_PAP_INFO", "papInfo", "Merchant information string"],
      ["GETPAY_OPR_KEY", "oprKey", "Operator key. Visible in the browser."],
      ["GETPAY_WEBSITE_DOMAIN", "websiteDomain", "Registered HTTPS origin"],
      ["GETPAY_BUSINESS_NAME", "businessName", "Name shown at checkout"],
      ["GETPAY_IMAGE_URL", "imageUrl", "HTTPS logo address"],
    ],
    sandboxEnv:
      "GETPAY_PAP_INFO=\nGETPAY_OPR_KEY=\nGETPAY_WEBSITE_DOMAIN=https://shop.example\nGETPAY_BUSINESS_NAME='Tea shop'\nGETPAY_IMAGE_URL=https://shop.example/logo.png",
    config: `    papInfo: env.GETPAY_PAP_INFO!,
    oprKey: env.GETPAY_OPR_KEY!,
    websiteDomain: env.GETPAY_WEBSITE_DOMAIN!,
    businessName: env.GETPAY_BUSINESS_NAME!,
    imageUrl: env.GETPAY_IMAGE_URL!,`,
    configNote: "Both `papInfo` and `oprKey` reach the browser by GetPay's design. Neither one is a secret.",
    warning:
      "GetPay answers status questions for any transaction, whoever asks, and its operator key is public. The SDK cannot prove the money reached your account, so it never returns `paid` for GetPay. Confirm each payment in your merchant portal before delivering.",
    checkoutNote: [
      "The return URL must have the same origin as `websiteDomain`.",
      "The SDK converts paisa to the rupee number GetPay expects.",
      "This call prepares options only and does not contact GetPay.",
    ],
    action: `{
  "type": "getpay",
  "options": {
    "papInfo": "...",
    "oprKey": "...",
    "clientRequestId": "9f2c41d07be85a3310c4",
    "price": 125.5,
    "currency": "NPR",
    "callbackUrl": { "successUrl": "...", "failUrl": "..." }
  }
}`,
    actionNote: "Shortened.",
    browser:
      "Load the library address from your bank on both the checkout page and the payment page. On the checkout page, start it with the options. The payment page needs an empty `<div id=\"checkout\"></div>` for the card form.",
    browserCode: `// checkout page, after loading the GetPay library
export function openGetPay(action) {
  const options = {
    ...action.options,
    onSuccess: () => location.assign("/card-payment"),
    onError: () => alert("Card checkout could not start. Try again."),
  };
  new GetPay(options).initialize();
}`,
    verifyArg: "token",
    verifyTitle: "Verify the return token",
    verifyText:
      "Some cards return the token after `#`, so a page must [read it and post it](/docs/callbacks/#getpay-token) to your server. The SDK checks the token, client ID, currency and amount.",
    statuses: [
      ["PENDING", "In progress. Check again later.", "pending"],
      ["SUCCESS and every other status", "Check the merchant portal", "review"],
    ],
    transaction: "None. Record the reference from your merchant portal.",
    sandbox: [
      "Ask your bank for test cards, and test on the registered domain.",
      "Use separate pages for checkout, payment, success and failure. GetPay warns that combining them causes caching problems.",
      "Check that a successful payment returns `review` and does not release the order.",
    ],
    problems: [
      ["The card form answers `401`", "Your domain is not registered with NCHL yet."],
      ["No token in the query", "Read the part of the URL after `#`."],
      ["A successful payment is never `paid`", "This is deliberate. See the warning above."],
      ["checkout throws about the origin", "Use the registered domain for the return URL, including `www` if you registered it."],
    ],
    goLive: [
      "Get the live values and library address from your bank.",
      "Register the live domain with NCHL, then set `mode: \"production\"`.",
      "Decide who checks the merchant portal and how often. Refunds also go through it.",
    ],
    limits: [
      ["Attempt ID", "Keep to 50 letters, digits or hyphens"],
      ["Return URL", "Same origin as `websiteDomain`"],
      ["Token", "Up to 2048 characters"],
    ],
    endpoints: [["Checkout and status", "uat-bank-getpay.nchl.com.np", "ecom-getpay.nchl.com.np"]],
  },
};
