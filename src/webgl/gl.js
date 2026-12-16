export function program(gl, vertex, fragment) {
  const shaders = [], p = gl.createProgram();
  try {
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(kind); shaders.push(shader); gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  } catch (e) { gl.deleteProgram(p); throw e; }
  finally { for (const shader of shaders) gl.deleteShader(shader); }
}

export function texture2d(gl, width, height, internal = gl.RGBA8, filter = gl.LINEAR) {
  const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texStorage2D(gl.TEXTURE_2D, 1, internal, width, height); return texture;
}

export class GpuTimer {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.pending = []; this.samples = {}; }
  begin(label) {
    if (!this.ext || this.active || this.pending.length > 24) return;
    const q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.active = { q, label };
  }
  end() { if (this.active) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pending.push(this.active); this.active = null; } }
  poll() {
    if (!this.ext || !this.pending.length) return;
    if (this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) { this.clear(); this.samples = {}; return; }
    while (this.pending.length && this.gl.getQueryParameter(this.pending[0].q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const { q, label } = this.pending.shift(), a = this.samples[label] ??= [];
      a.push(this.gl.getQueryParameter(q, this.gl.QUERY_RESULT)/1e6); if (a.length > 1200) a.shift(); this.gl.deleteQuery(q);
    }
  }
  clear() { this.end(); for (const {q} of this.pending) this.gl.deleteQuery(q); this.pending = []; }
}
