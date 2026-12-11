/**
 * r185 compatibility shims for the newer-three APIs this port expects.
 *
 * CubeTextureNode.setupUV (r185) multiplies the sampling direction by
 * materialEnvRotation, whose onObjectUpdate callback reads
 * scene.environment — and inside a compute kernel (updateForCompute) the
 * scene is null, so every cubeTexture() in a compute graph throws
 * "Cannot read properties of null (reading 'environment')". The newer three
 * this experiment pins dropped the rotation from setupUV entirely
 * (scene.environmentRotation is identity here anyway). Patch it back out,
 * keeping r185's depth-texture branch.
 */
import { CubeTextureNode, WebGPUCoordinateSystem } from 'three/webgpu';
import { vec3 } from 'three/tsl';

CubeTextureNode.prototype.setupUV = function ( builder, uvNode ) {

	const texture = this.value;

	if ( texture.isDepthTexture === true ) {

		return builder.renderer.coordinateSystem === WebGPUCoordinateSystem
			? vec3( uvNode.x, uvNode.y.negate(), uvNode.z )
			: uvNode;

	}

	if ( builder.renderer.coordinateSystem === WebGPUCoordinateSystem || ! texture.isRenderTargetTexture ) {

		uvNode = vec3( uvNode.x.negate(), uvNode.yz );

	}

	return uvNode;

};