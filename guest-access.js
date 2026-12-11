(() => {
    "use strict";
    const key = "piko.guest.access.v1";
    const expected = "83a18b1d7272b144427cc9096a37957700f5f697913dc3def1dc0ed62ce9d114";
    try {
        if (sessionStorage.getItem(key) === expected) return;
    } catch (_) {}
    const target = location.pathname.split("/").pop() || "index.html";
    location.replace("guest.html?next=" + encodeURIComponent(target) + "&query=" + encodeURIComponent(location.search) + "&fragment=" + encodeURIComponent(location.hash));
    document.open();
    document.write("<!doctype html><html><head><title>Piko Sound Studio</title></head><body style='background:#181818;color:white;font:16px system-ui;padding:32px'>Opening Piko Sound Studio entrance…</body></html>");
    document.close();
})();
