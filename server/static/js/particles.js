// Lightweight static background mode: disables the continuous 60fps canvas loop and blurred blobs
(function () {
    const canvas = document.getElementById("bg-particles");
    if (!canvas) return;

    if (canvas.tagName === "CANVAS" && canvas.getContext) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
            ctx.clearRect(0, 0, canvas.width || 0, canvas.height || 0);
        }
    }
    canvas.style.display = "none";
})();
