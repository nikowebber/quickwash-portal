/* Quickwash online booking for any website: <div id="quickwash-booking"></div><script src="https://portal.quickwashct.com/embed.js" async></script> */
(function () {
  var me = document.currentScript;
  var origin = me ? new URL(me.src).origin : "https://portal.quickwashct.com";
  function mount(box) {
    if (box.getAttribute("data-mounted")) return;
    box.setAttribute("data-mounted", "1");
    var f = document.createElement("iframe");
    f.src = origin + "/book?embed=1";
    f.title = "Book online";
    f.setAttribute("scrolling", "no");
    f.style.cssText = "width:100%;border:0;display:block;height:900px;overflow:hidden;background:transparent";
    f.allow = "geolocation";
    box.appendChild(f);
    window.addEventListener("message", function (e) {
      if (e.origin !== origin || e.source !== f.contentWindow || !e.data) return;
      if (e.data.type === "quickwash-booking:height") f.style.height = e.data.height + "px";
      if (e.data.type === "quickwash-booking:scroll") {
        var top = f.getBoundingClientRect().top + window.pageYOffset + (e.data.top || 0) - 80;
        if (top < window.pageYOffset) window.scrollTo({ top: top, behavior: "smooth" });
      }
    });
  }
  function run() {
    var boxes = document.querySelectorAll("#quickwash-booking, [data-quickwash-booking]");
    if (!boxes.length && me && me.parentNode) { var d = document.createElement("div"); me.parentNode.insertBefore(d, me); boxes = [d]; }
    for (var i = 0; i < boxes.length; i++) mount(boxes[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
