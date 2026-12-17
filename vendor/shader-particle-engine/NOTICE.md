# ShaderParticleEngine

From https://github.com/squarefeet/ShaderParticleEngine (commit 05c3cbfdb44dff33b7b597452f81c0216da96e59),
Copyright (C) 2015 Luke Moody, MIT License (`LICENSE`).

Kept for reference: the vertex/fragment shader assembly (`SPE.shaders.js`) and its chunks
(`SPE.shaderChunks.js`) — attribute-driven particles whose position, size, colour and opacity
are computed from age in the vertex shader, values over lifetime as 4 keys, branch-free GLSL.

Our modern module is `src/shared/particles/` (`createGpuEmitter`, pure maths in `maths.js`),
written fresh: birth time instead of a per-frame age upload, 4-key values as per-emitter
uniforms, instanced camera-facing quads instead of gl.POINTS, ring-buffer emission with
`addUpdateRange`, sprite-sheet frames, drag as exponential velocity decay. Proof: `/resources-lab.html`.
