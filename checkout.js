/* DeanWay Labs — checkout links (LIVE mode, DeanWay LLC).
   All 12 Stripe Payment Links live. Guardian link is $9.99 first-five
   (restricted to 5 completed sessions); regular $14.99 link recorded in
   stripe-live-links.json for swap-in after. */
window.DWL_CHECKOUT = {
  governor_29: "https://buy.stripe.com/9B6eV5gHuaHdgXf0z5bMQ03",
  sentinel_19: "https://buy.stripe.com/fZufZ98aY8z5gXfgy3bMQ04",
  bundle_39: "https://buy.stripe.com/28E28jezmg1x9uN2HdbMQ05",
  brain_qwen_instruct: "https://buy.stripe.com/4gM7sDbna7v136p0z5bMQ06",
  brain_opencoder: "https://buy.stripe.com/dRmaEP62Q3eL5exftZbMQ07",
  brain_qwen_coder: "https://buy.stripe.com/dRm9AL8aYaHd6iB81xbMQ08",
  brain_functiongemma: "https://buy.stripe.com/6oU9AL0Iw7v10Yh5TpbMQ09",
  brain_gemma3: "https://buy.stripe.com/5kQ28jezmcPlcGZ81xbMQ0a",
  brain_bundle: "https://buy.stripe.com/7sYdR18aY02z22l0z5bMQ0b",
  governance_brain: "https://buy.stripe.com/cNi8wHezmaHdeP7chNbMQ00",
  clinic_brain: "https://buy.stripe.com/8x214faj65mT36pchNbMQ01",
  guardian: "https://buy.stripe.com/fZuaEP8aY2aHcGZ6XtbMQ02",
  fractional_foundation: "https://buy.stripe.com/aFa14ffDqdTp8qJftZbMQ0j",
  fractional_buildout: "https://buy.stripe.com/7sY9AL4YM6qXfTb81xbMQ0k",
  fractional_buildout_plus: "https://buy.stripe.com/7sY3cnezm02z9uN5TpbMQ0l"
};

(function () {
  "use strict";
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-checkout]") : null;
    if (!b) return;
    var key = b.getAttribute("data-checkout");
    var url = (window.DWL_CHECKOUT || {})[key];
    if (!url || url === "TODO") {
      var note = b.parentElement ? b.parentElement.querySelector(".buy-note") : null;
      if (note) {
        note.hidden = false;
        note.textContent = "Checkout isn't available for this item yet — email jon@deanwaylabs.com.";
      }
      return;
    }
    window.location.href = url;
  });
})();
