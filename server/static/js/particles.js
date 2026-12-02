// AuthLX-Style Lightweight GPU WebGL Fluid Cursor Trail (Zero-Lag, Theme-Aware)
(function () {
    const canvas = document.getElementById("bg-particles");
    if (!canvas || canvas.tagName !== "CANVAS") return;

    // Keep mobile & reduced-motion devices completely zero-overhead
    if (window.innerWidth < 768 || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
        canvas.style.display = "none";
        return;
    }

    canvas.style.display = "block";
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "0";

    const isDashboard = Boolean(document.querySelector(".app-container"));
    const baseOpacity = isDashboard ? 0.42 : 0.78;
    canvas.style.opacity = String(baseOpacity);

    const THEME_RGB = {
        cyan: [0.06, 0.72, 0.92],
        purple: [0.62, 0.24, 0.94],
        blue: [0.22, 0.50, 0.96],
        emerald: [0.08, 0.76, 0.52],
        oled: [0.75, 0.78, 0.85],
        crimson: [0.92, 0.16, 0.36]
    };

    function getThemeColor() {
        const t = document.documentElement.getAttribute("data-theme") || "cyan";
        return THEME_RGB[t] || THEME_RGB.purple;
    }

    let activeColor = getThemeColor();
    window.addEventListener("themeChanged", () => {
        activeColor = getThemeColor();
    });

    // Try fast WebGL2 Half-Float GPU fluid simulation (only runs when cursor moves or dye is active)
    function initWebGLFluid() {
        const gl = canvas.getContext("webgl2", { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true });
        if (!gl) return false;

        const extColor = gl.getExtension("EXT_color_buffer_float");
        const extLinear = gl.getExtension("OES_texture_float_linear");
        if (!extColor) return false;

        const SIM_RES = 96;
        const DYE_RES = 384;
        const filtering = extLinear ? gl.LINEAR : gl.NEAREST;

        function resizeCanvas() {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            const w = Math.floor(window.innerWidth * dpr * 0.5);
            const h = Math.floor(window.innerHeight * dpr * 0.5);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
            }
        }
        resizeCanvas();
        window.addEventListener("resize", resizeCanvas);

        const baseVert = `#version 300 es
            precision highp float;
            in vec2 aPosition;
            out vec2 vUv;
            out vec2 vL;
            out vec2 vR;
            out vec2 vT;
            out vec2 vB;
            uniform vec2 texelSize;
            void main () {
                vUv = aPosition * 0.5 + 0.5;
                vL = vUv - vec2(texelSize.x, 0.0);
                vR = vUv + vec2(texelSize.x, 0.0);
                vT = vUv + vec2(0.0, texelSize.y);
                vB = vUv - vec2(0.0, texelSize.y);
                gl_Position = vec4(aPosition, 0.0, 1.0);
            }`;

        const splatFrag = `#version 300 es
            precision highp float;
            in vec2 vUv;
            uniform sampler2D uTarget;
            uniform float aspectRatio;
            uniform vec3 color;
            uniform vec2 point;
            uniform float radius;
            out vec4 fragColor;
            void main () {
                vec2 p = vUv - point.xy;
                p.x *= aspectRatio;
                vec3 splat = exp(-dot(p, p) / radius) * color;
                vec3 base = texture(uTarget, vUv).xyz;
                fragColor = vec4(base + splat, 1.0);
            }`;

        const advectionFrag = `#version 300 es
            precision highp float;
            in vec2 vUv;
            uniform sampler2D uVelocity;
            uniform sampler2D uSource;
            uniform vec2 texelSize;
            uniform float dt;
            uniform float dissipation;
            out vec4 fragColor;
            void main () {
                vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
                vec4 result = texture(uSource, coord);
                float decay = 1.0 + dissipation * dt;
                fragColor = result / decay;
            }`;

        const divergenceFrag = `#version 300 es
            precision mediump float;
            in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
            uniform sampler2D uVelocity;
            out vec4 fragColor;
            void main () {
                float L = texture(uVelocity, vL).x;
                float R = texture(uVelocity, vR).x;
                float T = texture(uVelocity, vT).y;
                float B = texture(uVelocity, vB).y;
                vec2 C = texture(uVelocity, vUv).xy;
                if (vL.x < 0.0) L = -C.x;
                if (vR.x > 1.0) R = -C.x;
                if (vT.y > 1.0) T = -C.y;
                if (vB.y < 0.0) B = -C.y;
                float div = 0.5 * (R - L + T - B);
                fragColor = vec4(div, 0.0, 0.0, 1.0);
            }`;

        const curlFrag = `#version 300 es
            precision mediump float;
            in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
            uniform sampler2D uVelocity;
            out vec4 fragColor;
            void main () {
                float L = texture(uVelocity, vL).y;
                float R = texture(uVelocity, vR).y;
                float T = texture(uVelocity, vT).x;
                float B = texture(uVelocity, vB).x;
                float vorticity = R - L - T + B;
                fragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
            }`;

        const vorticityFrag = `#version 300 es
            precision highp float;
            in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
            uniform sampler2D uVelocity;
            uniform sampler2D uCurl;
            uniform float curl;
            uniform float dt;
            out vec4 fragColor;
            void main () {
                float L = texture(uCurl, vL).x;
                float R = texture(uCurl, vR).x;
                float T = texture(uCurl, vT).x;
                float B = texture(uCurl, vB).x;
                float C = texture(uCurl, vUv).x;
                vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
                force /= length(force) + 0.0001;
                force *= curl * C;
                force.y *= -1.0;
                vec2 velocity = texture(uVelocity, vUv).xy + force * dt;
                velocity = clamp(velocity, -1000.0, 1000.0);
                fragColor = vec4(velocity, 0.0, 1.0);
            }`;

        const pressureFrag = `#version 300 es
            precision mediump float;
            in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
            uniform sampler2D uPressure;
            uniform sampler2D uDivergence;
            out vec4 fragColor;
            void main () {
                float L = texture(uPressure, vL).x;
                float R = texture(uPressure, vR).x;
                float T = texture(uPressure, vT).x;
                float B = texture(uPressure, vB).x;
                float div = texture(uDivergence, vUv).x;
                float pressure = (L + R + B + T - div) * 0.25;
                fragColor = vec4(pressure, 0.0, 0.0, 1.0);
            }`;

        const gradSubFrag = `#version 300 es
            precision mediump float;
            in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
            uniform sampler2D uPressure;
            uniform sampler2D uVelocity;
            out vec4 fragColor;
            void main () {
                float L = texture(uPressure, vL).x;
                float R = texture(uPressure, vR).x;
                float T = texture(uPressure, vT).x;
                float B = texture(uPressure, vB).x;
                vec2 velocity = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
                fragColor = vec4(velocity, 0.0, 1.0);
            }`;

        const displayFrag = `#version 300 es
            precision highp float;
            in vec2 vUv;
            uniform sampler2D uTexture;
            out vec4 fragColor;
            void main () {
                vec3 c = texture(uTexture, vUv).rgb;
                float a = clamp(max(c.r, max(c.g, c.b)) * 1.35, 0.0, 0.85);
                fragColor = vec4(c * a, a);
            }`;

        function compile(type, src) {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
            return s;
        }

        function createProgram(fragSrc) {
            const vs = compile(gl.VERTEX_SHADER, baseVert);
            const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
            if (!vs || !fs) return null;
            const prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
            const uniforms = {};
            const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < count; i++) {
                const name = gl.getActiveUniform(prog, i).name;
                uniforms[name] = gl.getUniformLocation(prog, name);
            }
            return {
                prog,
                uniforms,
                bind() { gl.useProgram(prog); }
            };
        }

        const pSplat = createProgram(splatFrag);
        const pAdv = createProgram(advectionFrag);
        const pDiv = createProgram(divergenceFrag);
        const pCurl = createProgram(curlFrag);
        const pVort = createProgram(vorticityFrag);
        const pPress = createProgram(pressureFrag);
        const pGrad = createProgram(gradSubFrag);
        const pDisp = createProgram(displayFrag);
        if (!pSplat || !pAdv || !pDiv || !pCurl || !pVort || !pPress || !pGrad || !pDisp) return false;

        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
        const idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(0);

        function blit(target) {
            if (!target) {
                gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            } else {
                gl.viewport(0, 0, target.w, target.h);
                gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
            }
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
        }

        function createFBO(w, h, internalFormat, format, type, param) {
            gl.activeTexture(gl.TEXTURE0);
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
            const fbo = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            return {
                tex, fbo, w, h,
                attach(id) {
                    gl.activeTexture(gl.TEXTURE0 + id);
                    gl.bindTexture(gl.TEXTURE_2D, tex);
                    return id;
                }
            };
        }

        function createDoubleFBO(w, h, internalFormat, format, type, param) {
            const a = createFBO(w, h, internalFormat, format, type, param);
            const b = createFBO(w, h, internalFormat, format, type, param);
            if (!a || !b) return null;
            return {
                w, h, tx: 1 / w, ty: 1 / h, read: a, write: b,
                swap() { const t = this.read; this.read = this.write; this.write = t; }
            };
        }

        const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
        const simW = Math.round(SIM_RES * aspect);
        const simH = SIM_RES;
        const dyeW = Math.round(DYE_RES * aspect);
        const dyeH = DYE_RES;

        const velocity = createDoubleFBO(simW, simH, gl.RG16F, gl.RG, gl.HALF_FLOAT, filtering);
        const dye = createDoubleFBO(dyeW, dyeH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, filtering);
        const divergence = createFBO(simW, simH, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
        const curl = createFBO(simW, simH, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
        const pressure = createDoubleFBO(simW, simH, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
        if (!velocity || !dye || !divergence || !curl || !pressure) return false;

        const pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, dx: 0, dy: 0, moved: false };
        let activityTimer = 0;

        function splat(x, y, dx, dy, rgb) {
            const ar = canvas.width / Math.max(canvas.height, 1);
            pSplat.bind();
            gl.uniform1i(pSplat.uniforms.uTarget, velocity.read.attach(0));
            gl.uniform1f(pSplat.uniforms.aspectRatio, ar);
            gl.uniform2f(pSplat.uniforms.point, x, y);
            gl.uniform3f(pSplat.uniforms.color, dx, dy, 0.0);
            gl.uniform1f(pSplat.uniforms.radius, 0.0022);
            blit(velocity.write);
            velocity.swap();

            gl.uniform1i(pSplat.uniforms.uTarget, dye.read.attach(0));
            gl.uniform3f(pSplat.uniforms.color, rgb[0], rgb[1], rgb[2]);
            gl.uniform1f(pSplat.uniforms.radius, 0.0045);
            blit(dye.write);
            dye.swap();
        }

        // Initial gentle ambient plume on load
        setTimeout(() => {
            splat(0.5, 0.62, 120, 80, [activeColor[0] * 0.45, activeColor[1] * 0.45, activeColor[2] * 0.45]);
            activityTimer = 2.5;
            startLoop();
        }, 60);

        window.addEventListener("pointermove", (e) => {
            const nx = e.clientX / Math.max(window.innerWidth, 1);
            const ny = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
            pointer.dx = (nx - pointer.x) * 4200;
            pointer.dy = (ny - pointer.y) * 4200;
            pointer.x = nx;
            pointer.y = ny;
            if (Math.abs(pointer.dx) > 0.1 || Math.abs(pointer.dy) > 0.1) {
                pointer.moved = true;
                activityTimer = 3.2;
                startLoop();
            }
        }, { passive: true });

        let rafId = null;
        let lastTime = performance.now();

        function step(dt) {
            gl.disable(gl.BLEND);

            pCurl.bind();
            gl.uniform2f(pCurl.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pCurl.uniforms.uVelocity, velocity.read.attach(0));
            blit(curl);

            pVort.bind();
            gl.uniform2f(pVort.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pVort.uniforms.uVelocity, velocity.read.attach(0));
            gl.uniform1i(pVort.uniforms.uCurl, curl.attach(1));
            gl.uniform1f(pVort.uniforms.curl, 24.0);
            gl.uniform1f(pVort.uniforms.dt, dt);
            blit(velocity.write);
            velocity.swap();

            pDiv.bind();
            gl.uniform2f(pDiv.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pDiv.uniforms.uVelocity, velocity.read.attach(0));
            blit(divergence);

            pPress.bind();
            gl.uniform2f(pPress.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pPress.uniforms.uDivergence, divergence.attach(0));
            for (let i = 0; i < 8; i++) {
                gl.uniform1i(pPress.uniforms.uPressure, pressure.read.attach(1));
                blit(pressure.write);
                pressure.swap();
            }

            pGrad.bind();
            gl.uniform2f(pGrad.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pGrad.uniforms.uPressure, pressure.read.attach(0));
            gl.uniform1i(pGrad.uniforms.uVelocity, velocity.read.attach(1));
            blit(velocity.write);
            velocity.swap();

            pAdv.bind();
            gl.uniform2f(pAdv.uniforms.texelSize, velocity.tx, velocity.ty);
            gl.uniform1i(pAdv.uniforms.uVelocity, velocity.read.attach(0));
            gl.uniform1i(pAdv.uniforms.uSource, velocity.read.attach(0));
            gl.uniform1f(pAdv.uniforms.dt, dt);
            gl.uniform1f(pAdv.uniforms.dissipation, 2.1);
            blit(velocity.write);
            velocity.swap();

            gl.uniform2f(pAdv.uniforms.texelSize, dye.tx, dye.ty);
            gl.uniform1i(pAdv.uniforms.uVelocity, velocity.read.attach(0));
            gl.uniform1i(pAdv.uniforms.uSource, dye.read.attach(1));
            gl.uniform1f(pAdv.uniforms.dissipation, 1.35);
            blit(dye.write);
            dye.swap();

            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            pDisp.bind();
            gl.uniform1i(pDisp.uniforms.uTexture, dye.read.attach(0));
            blit(null);
        }

        function frame(now) {
            if (document.hidden) {
                rafId = null;
                return;
            }
            const dt = Math.min((now - lastTime) / 1000, 0.033);
            lastTime = now;

            if (pointer.moved) {
                pointer.moved = false;
                splat(pointer.x, pointer.y, pointer.dx, pointer.dy, [
                    activeColor[0] * 0.28,
                    activeColor[1] * 0.28,
                    activeColor[2] * 0.28
                ]);
            }

            step(dt);
            activityTimer -= dt;

            if (activityTimer > 0) {
                rafId = requestAnimationFrame(frame);
            } else {
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.clearColor(0, 0, 0, 0);
                gl.clear(gl.COLOR_BUFFER_BIT);
                rafId = null;
            }
        }

        function startLoop() {
            if (!rafId && !document.hidden) {
                lastTime = performance.now();
                rafId = requestAnimationFrame(frame);
            }
        }

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && activityTimer > 0) startLoop();
        });

        return true;
    }

    // Fallback: ultra-light soft cursor aura if WebGL2 float FBOs are unsupported
    if (!initWebGLFluid()) {
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            canvas.style.display = "none";
            return;
        }
        let mx = -9999, my = -9999, tx = -9999, ty = -9999, raf = null;
        function resize2d() {
            canvas.width = Math.floor(window.innerWidth * 0.5);
            canvas.height = Math.floor(window.innerHeight * 0.5);
        }
        resize2d();
        window.addEventListener("resize", resize2d);
        window.addEventListener("pointermove", (e) => {
            tx = e.clientX * 0.5;
            ty = e.clientY * 0.5;
            if (mx < 0) { mx = tx; my = ty; }
            if (!raf) raf = requestAnimationFrame(draw2d);
        }, { passive: true });
        function draw2d() {
            mx += (tx - mx) * 0.14;
            my += (ty - my) * 0.14;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const [r, g, b] = activeColor.map(v => Math.round(v * 255));
            const grad = ctx.createRadialGradient(mx, my, 0, mx, my, 160);
            grad.addColorStop(0, `rgba(${r},${g},${b},0.22)`);
            grad.addColorStop(0.5, `rgba(${r},${g},${b},0.06)`);
            grad.addColorStop(1, "transparent");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            if (Math.abs(tx - mx) > 0.5 || Math.abs(ty - my) > 0.5) {
                raf = requestAnimationFrame(draw2d);
            } else {
                raf = null;
            }
        }
    }
})();
