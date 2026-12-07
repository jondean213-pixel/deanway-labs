/* DeanWay Labs — checkout links (TEST mode, DeanWay LLC).
   All 9 Stripe Payment Links are filled in (created Dec 4, TEST mode).
   "TODO" means a link does not exist yet — the Buy button shows an honest
   "not live yet" note instead of going anywhere. No real charges in test. */
window.DWL_CHECKOUT = {
  governor_29: "https://buy.stripe.com/test_8x214faj65mT36pchNbMQ01",
  sentinel_19: "https://buy.stripe.com/test_fZuaEP8aY2aHcGZ6XtbMQ02",
  bundle_39: "https://buy.stripe.com/test_9B6eV5gHuaHdgXf0z5bMQ03",
  brain_qwen_instruct: "https://buy.stripe.com/test_fZufZ98aY8z5gXfgy3bMQ04",
  brain_opencoder: "https://buy.stripe.com/test_28E28jezmg1x9uN2HdbMQ05",
  brain_qwen_coder: "https://buy.stripe.com/test_4gM7sDbna7v136p0z5bMQ06",
  brain_functiongemma: "https://buy.stripe.com/test_dRmaEP62Q3eLSexftZbMQ07",
  brain_gemma3: "https://buy.stripe.com/test_dRm9AL8aYaHd6iB81xbMQ08",
  brain_bundle: "https://buy.stripe.com/test_6oU9AL0Iw7v10Yh5TpbMQ09"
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
        note.textContent = "Checkout isn't live yet — Jon is verifying test payments first. Check back soon.";
      }
      return;
    }
    window.location.href = url;
  });
})();
