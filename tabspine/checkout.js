(() => {
  const buy = document.getElementById("buy-pro");
  const status = document.getElementById("checkout-status");
  const input = document.getElementById("tx-input");
  const lookupButton = document.getElementById("tx-lookup-btn");
  const result = document.getElementById("tx-result");
  const key = document.getElementById("license-key");
  const transaction = /^txn_[a-z0-9]{26}$/;
  const query = new URLSearchParams(location.search);
  const paymentLink = !query.has("tx") && transaction.test(query.get("_ptxn"));
  let initialized = false;
  let completed = false;

  function checkoutError() {
    buy.disabled = false;
    status.textContent = status.dataset?.error || "Checkout is unavailable. Please try again or email zalevskytools@gmail.com.";
  }

  function onCheckout(event) {
    if (completed && event.name !== "checkout.completed") return;
    if (event.name === "checkout.completed") {
      completed = true;
      buy.disabled = true;
      const id = event.data?.transaction_id;
      if (transaction.test(id)) {
        location.replace("?tx=" + id + "#retrieve-key");
      } else {
        status.textContent = status.dataset?.receipt || "Use your Paddle receipt to retrieve your license below. Do not pay again.";
      }
    } else if (event.name === "checkout.error" || event.name === "checkout.payment.error") {
      checkoutError();
    } else if (event.name === "checkout.closed" || event.name === "checkout.loaded") {
      buy.disabled = event.name === "checkout.loaded";
      status.textContent = "";
    }
  }

  function openCheckout() {
    buy.disabled = true;
    status.textContent = status.dataset?.opening || "Opening Paddle Checkout...";
    function start() {
      try {
        if (!initialized) {
          window.Paddle.Initialize({
            token: "live_409cfec076eef8663fd52c3f0cf",
            eventCallback: onCheckout,
          });
          initialized = true;
          // Paddle.js opens the payment link automatically on first load.
          if (paymentLink) return;
        }
        window.Paddle.Checkout.open(paymentLink ? { transactionId: query.get("_ptxn") } : {
          items: [{ priceId: "pri_01maa8rs96cd6axyjpgb3fy3vs", quantity: 1 }],
          settings: { variant: "one-page" },
        });
      } catch {
        checkoutError();
      }
    }

    if (window.Paddle) return start();
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = start;
    script.onerror = checkoutError;
    document.head.append(script);
  }

  function clearKey() {
    key.hidden = true;
    key.textContent = "";
    result.textContent = "";
    input.removeAttribute("aria-invalid");
  }

  async function lookup(automatic) {
    clearKey();
    const id = input.value.trim();
    if (!transaction.test(id)) {
      input.setAttribute("aria-invalid", "true");
      result.textContent = result.dataset?.invalid || "Enter the complete transaction ID starting with txn_ from your Paddle receipt.";
      if (!automatic) input.focus();
      return;
    }
    input.disabled = lookupButton.disabled = true;
    result.textContent = result.dataset?.loading || "Looking up your license key...";
    try {
      // The signed webhook and KV replication may arrive after the browser returns.
      for (const delay of automatic ? [0, 2000, 4000, 8000, 16000, 30000] : [0]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        const response = await fetch("https://tabspine-license.zalevsky-hub.workers.dev/api/licenses/by-transaction?tx=" + id, {
          cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000),
        });
        if (response.status === 404) {
          result.textContent = result.dataset?.waiting || "Waiting for payment confirmation. This may take a minute.";
          continue;
        }
        if (response.status === 403) {
          result.textContent = result.dataset?.revoked || "This license was refunded or revoked.";
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!data.license_key) throw new Error();
        result.textContent = result.dataset?.success || "Paste this key in TabSpine Settings > Upgrade to Pro.";
        key.textContent = data.license_key;
        key.hidden = false;
        return;
      }
      result.textContent = result.dataset?.missing || "No key found yet. Check your transaction ID or try again in a minute. Do not pay again.";
    } catch {
      result.textContent = result.dataset?.error || "Could not retrieve your key. Try again or email zalevskytools@gmail.com. Do not pay again.";
    } finally {
      input.disabled = lookupButton.disabled = false;
    }
  }

  buy.onclick = openCheckout;
  input.oninput = clearKey;
  document.getElementById("tx-form").onsubmit = event => {
    event.preventDefault();
    lookup(false);
  };
  if (query.has("tx")) {
    history.replaceState(null, "", location.pathname + "#retrieve-key");
    input.value = query.get("tx");
    document.getElementById("retrieve-key").scrollIntoView();
    lookup(true);
  } else if (paymentLink) {
    openCheckout();
  }
})();
