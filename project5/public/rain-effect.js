/**
 * Heartfelt rain-on-glass (Martijn Steinrucken / BigWings, 2017)
 * Adapted from Shadertoy to WebGL2. Texture = plant photo in each popup.
 * License: CC BY-NC-SA 3.0
 */
(function (global) {
  const VERT = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const FRAG = `#version 300 es
precision highp float;

uniform vec3 iResolution;
uniform float iTime;
uniform sampler2D iChannel0;
uniform vec2 uTexSize;
uniform vec2 uViewSize;
uniform float uRainAmount;
uniform float uEnabled;

out vec4 fragColor;

#define S(a, b, t) smoothstep(a, b, t)

vec3 N13(float p) {
   vec3 p3 = fract(vec3(p) * vec3(.1031,.11369,.13787));
   p3 += dot(p3, p3.yzx + 19.19);
   return fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));
}

float N(float t) {
    return fract(sin(t*12345.564)*7658.76);
}

float Saw(float b, float t) {
	return S(0., b, t)*S(1., b, t);
}

vec2 DropLayer2(vec2 uv, float t) {
    vec2 UV = uv;
    uv.y += t*0.75;
    vec2 a = vec2(6., 1.);
    vec2 grid = a*2.;
    vec2 id = floor(uv*grid);
    float colShift = N(id.x);
    uv.y += colShift;
    id = floor(uv*grid);
    vec3 n = N13(id.x*35.2+id.y*2376.1);
    vec2 st = fract(uv*grid)-vec2(.5, 0.);
    float x = n.x-.5;
    float y = UV.y*20.;
    float wiggle = sin(y+sin(y));
    x += wiggle*(.5-abs(x))*(n.z-.5);
    x *= .7;
    float ti = fract(t+n.z);
    y = (Saw(.85, ti)-.5)*.9+.5;
    vec2 p = vec2(x, y);
    float d = length((st-p)*a.yx);
    float mainDrop = S(.4, .0, d);
    float r = sqrt(S(1., y, st.y));
    float cd = abs(st.x-x);
    float trail = S(.23*r, .15*r*r, cd);
    float trailFront = S(-.02, .02, st.y-y);
    trail *= trailFront*r*r;
    y = UV.y;
    float trail2 = S(.2*r, .0, cd);
    float droplets = max(0., (sin(y*(1.-y)*120.)-st.y))*trail2*trailFront*n.z;
    y = fract(y*10.)+(st.y-.5);
    float dd = length(st-vec2(x, y));
    droplets = S(.3, 0., dd);
    float m = mainDrop+droplets*r*trailFront;
    return vec2(m, trail);
}

float StaticDrops(vec2 uv, float t) {
	uv *= 40.;
    vec2 id = floor(uv);
    uv = fract(uv)-.5;
    vec3 n = N13(id.x*107.45+id.y*3543.654);
    vec2 p = (n.xy-.5)*.7;
    float d = length(uv-p);
    float fade = Saw(.025, fract(t+n.z));
    float c = S(.3, 0., d)*fract(n.z*10.)*fade;
    return c;
}

vec2 Drops(vec2 uv, float t, float l0, float l1, float l2) {
    float s = StaticDrops(uv, t)*l0;
    vec2 m1 = DropLayer2(uv, t)*l1;
    vec2 m2 = DropLayer2(uv*1.85, t)*l2;
    float c = s+m1.x+m2.x;
    c = S(.3, 1., c);
    return vec2(c, max(m1.y*l0, m2.y*l1));
}

// 1:1 pixels, centered crop (matches the centered <img>, no stretch).
vec2 windowToTexUV(vec2 fragCoord) {
  vec2 view = max(uViewSize, vec2(1.0));
  vec2 tex = max(uTexSize, vec2(1.0));
  vec2 cssPixel = fragCoord / max(iResolution.xy, vec2(1.0)) * view;
  vec2 origin = (tex - view) * 0.5;
  return (origin + cssPixel) / tex;
}

vec3 sampleTex(vec2 uv) {
  return texture(iChannel0, clamp(uv, 0.0, 1.0)).rgb;
}

void main() {
  vec2 fragCoord = gl_FragCoord.xy;
  vec2 screenUV = fragCoord / max(iResolution.xy, vec2(1.0));
  vec2 baseUV = windowToTexUV(fragCoord);

  if (uEnabled < 0.5) {
    fragColor = vec4(sampleTex(baseUV), 1.0);
    return;
  }

  vec2 uv = (fragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  float T = iTime + 12.0;
  float t = T * 0.2;
  float rainAmount = clamp(uRainAmount, 0.0, 1.0);

  float staticDrops = S(-0.5, 1., rainAmount) * 2.;
  float layer1 = S(0.25, 0.75, rainAmount);
  float layer2 = S(0.0, 0.5, rainAmount);

  vec2 c = Drops(uv, t, staticDrops, layer1, layer2);
  vec2 e = vec2(0.001, 0.);
  float cx = Drops(uv + e, t, staticDrops, layer1, layer2).x;
  float cy = Drops(uv + e.yx, t, staticDrops, layer1, layer2).x;
  vec2 n = vec2(cx - c.x, cy - c.x);

  // Keep refraction in texture-pixel space (no stretch / no mip LOD).
  vec2 texN = n * (uViewSize / max(uTexSize, vec2(1.0)));
  vec2 UV = baseUV + texN;

  // Soft blur without textureLod (mip LODs were causing black frames).
  float focus = mix(2.5, 1.0, S(0.1, 0.2, c.x));
  float spread = focus * 0.0012;
  vec3 col =
    sampleTex(UV) * 0.4 +
    sampleTex(UV + vec2(spread, 0.0)) * 0.15 +
    sampleTex(UV - vec2(spread, 0.0)) * 0.15 +
    sampleTex(UV + vec2(0.0, spread)) * 0.15 +
    sampleTex(UV - vec2(0.0, spread)) * 0.15;

  t = (T + 3.) * 0.5;
  float colFade = sin(t * 0.2) * 0.5 + 0.5;
  col *= mix(vec3(1.), vec3(0.8, 0.9, 1.3), colFade * 0.35);
  float lightning = sin(t * sin(t * 10.));
  lightning *= pow(max(0., sin(t + sin(t))), 10.);
  col *= 1. + lightning * 0.25;
  vec2 vuv = screenUV - 0.5;
  col *= 1. - dot(vuv, vuv) * 0.35;

  fragColor = vec4(col, 1.);
}`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(info || "shader compile failed");
    }
    return sh;
  }

  function createProgram(gl, vertSrc, fragSrc) {
    const vs = compile(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(info || "program link failed");
    }
    return prog;
  }

  function attach(canvas, img) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      throw new Error("WebGL2 not available");
    }

    const prog = createProgram(gl, VERT, FRAG);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, "a_pos");
    const uResolution = gl.getUniformLocation(prog, "iResolution");
    const uTime = gl.getUniformLocation(prog, "iTime");
    const uChannel0 = gl.getUniformLocation(prog, "iChannel0");
    const uTexSize = gl.getUniformLocation(prog, "uTexSize");
    const uViewSize = gl.getUniformLocation(prog, "uViewSize");
    const uRainAmount = gl.getUniformLocation(prog, "uRainAmount");
    const uEnabled = gl.getUniformLocation(prog, "uEnabled");

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let texW = img.naturalWidth || img.width || 1;
    let texH = img.naturalHeight || img.height || 1;
    let enabled = false;
    let rainAmount = 0.75;
    let raf = 0;
    let start = performance.now();
    let hasTexture = false;

    function uploadTexture() {
      texW = img.naturalWidth || img.width || 1;
      texH = img.naturalHeight || img.height || 1;
      if (!texW || !texH) {
        hasTexture = false;
        return false;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        hasTexture = true;
        return true;
      } catch (err) {
        console.warn("rain texture upload failed (CORS?)", err);
        hasTexture = false;
        return false;
      }
    }

    function resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(now) {
      if (!enabled) {
        raf = 0;
        return;
      }
      resizeCanvas();
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(uChannel0, 0);
      gl.uniform3f(uResolution, canvas.width, canvas.height, 1);
      gl.uniform2f(uTexSize, texW, texH);
      gl.uniform2f(uViewSize, window.innerWidth, window.innerHeight);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform1f(uRainAmount, rainAmount);
      gl.uniform1f(uEnabled, 1);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(render);
    }

    function setEnabled(on) {
      if (on) {
        const ok = uploadTexture();
        if (!ok) {
          console.warn("rain not enabled: missing texture");
          document.body.classList.remove("rain-on");
          enabled = false;
          return;
        }
        enabled = true;
        document.body.classList.add("rain-on");
        start = performance.now();
        resizeCanvas();
        if (!raf) raf = requestAnimationFrame(render);
      } else {
        enabled = false;
        document.body.classList.remove("rain-on");
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      }
    }

    function setRainAmount(amount) {
      rainAmount = Math.min(1, Math.max(0, amount));
    }

    function destroy() {
      setEnabled(false);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    }

    if (img.complete && img.naturalWidth) {
      uploadTexture();
    } else {
      img.addEventListener("load", uploadTexture, { once: true });
    }

    window.addEventListener("resize", () => {
      if (enabled) resizeCanvas();
    });

    return { setEnabled, setRainAmount, destroy, uploadTexture };
  }

  global.PlantRain = { attach };
})(window);
