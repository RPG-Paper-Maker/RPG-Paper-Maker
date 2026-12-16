const pluginName = "Platform jump";

const raycaster = new THREE.Raycaster();
const up = new THREE.Vector3(0, 1, 0);
const down = new THREE.Vector3(0, -1, 0);
const timeout = 10;
const tolerance = 0.011;

var jumpPlugin_gravity = 0.005;

function getPortionMeshes(result, portion, ignoreFloors = false, ignoreMountains = false, ignoreRest = false)
{
	if (!!portion)
	{
		if (!ignoreRest && !!portion.staticSpritesMesh)
			result.push(portion.staticSpritesMesh);
		if (!ignoreRest && !!portion.faceSpritesMesh)
			result.push(portion.faceSpritesMesh);
		if (!ignoreRest && !!portion.staticWallsList)
			for (const wall of portion.staticWallsList)
				result.push(wall);
		if (!ignoreRest && !!portion.staticObjects3DList)
			for (const wall of portion.staticObjects3DList)
				result.push(wall);
		if (!ignoreMountains && !!portion.staticMountainsList)
			for (const [, mountain] of portion.staticMountainsList)
				result.push(mountain.mesh);
		if (!ignoreFloors && !!portion.staticAutotilesList)
			for (const list of portion.staticAutotilesList)
				if (!!list)
					for (const autotile of list)
						result.push(autotile.mesh);
	}
}

function raycastFloors(position, direction, length, ignoreFloors = false, ignoreMountains = false, ignoreRest = false)
{
	const arr = [];
	if (!ignoreFloors)
		for (const [, floor] of Scene.Map.current.floorsChunks.chunks)
			arr.push(floor.mesh);
	for (var i = -1; i <= 1; i++)
		for (var j = -1; j <= 1; j++)
			for (var k = -1; k <= 1; k++)
				getPortionMeshes(arr, Scene.Map.current.getMapPortionByPosition(Core.Position.createFromVector3(position.clone().set(position.x + i, position.y + j, position.z + k))), ignoreFloors, ignoreMountains, ignoreRest);
	if (arr.length == 0)
		return null;
	raycaster.set(position, direction);
	raycaster.far = length;
	const intersect = raycaster.intersectObjects(arr);
	if (intersect.length > 0)
		return intersect[0].point.y;
	return null;
}

function getMeshLowestVertices(mesh, reverse = false)
{
	const positionAttribute = mesh.geometry.getAttribute("position");
	const vertex = new THREE.Vector3();
	const mp = Scene.Map.current.mapProperties;
	vertex.fromBufferAttribute(positionAttribute, 0);
	vertex.set(vertex.x % mp.length, vertex.y, vertex.z % mp.width);
	mesh.localToWorld(vertex);
	var limit = vertex.y;
	for (var j = 1; j < positionAttribute.count; j++)
	{
		vertex.fromBufferAttribute(positionAttribute, j);
		mesh.localToWorld(vertex);
		if ((!reverse && vertex.y < limit) || (reverse && vertex.y > limit))
			limit = vertex.y;
	}
	const arr = [];
	for (var j = 0; j < positionAttribute.count; j++)
	{
		vertex.fromBufferAttribute(positionAttribute, j);
		mesh.localToWorld(vertex);
		if (vertex.y == limit)
			arr.push(vertex.set(vertex.x % mp.length, vertex.y, vertex.z % mp.width).clone());
	}
	return arr;
}

function getFutureYPos(obj, vy, ignoreBB = false)
{
	const px = 1.0 / Data.Systems.SQUARE_SIZE;
	const len = Math.abs(vy) + px;
	const fpos = obj.position.clone().setY(obj.position.y + vy);
	if (vy < 0)
	{
		const posUpOnePixel = obj.position.clone().setY(obj.position.y + px);
		const collisionWithFloor = raycastFloors(posUpOnePixel, down, len, false, false, true);
		if (collisionWithFloor !== null)
			return collisionWithFloor;
		if (!!obj.meshBoundingBox)
		{
			const collisionWithOther = raycastFloors(posUpOnePixel, down, len, true, true, false);
			if (collisionWithOther !== null)
				return collisionWithOther + tolerance;
		}
	}
	if (!ignoreBB)
	{
		for (var i = 0; i < obj.meshBoundingBox?.length; i++)
		{
			obj.updateBBPosition(obj.position);
			const bbVertices = getMeshLowestVertices(obj.meshBoundingBox[i], vy > 0);
			for (const vertex of bbVertices)
			{
				vertex.setY(vertex.y + px);
				const collisionWithFloor = raycastFloors(vertex, vy < 0 ? down : up, len, false, true, true);
				if (collisionWithFloor !== null)
					return collisionWithFloor - (vy < 0 ? 0 : (bbVertices[0].y - obj.position.y));
				const collisionWithOther = raycastFloors(vertex, vy < 0 ? down : up, len, true, true, false);
				if (collisionWithOther !== null)
					return collisionWithOther - (vy < 0 ? 0 : (bbVertices[0].y - obj.position.y)) + tolerance;
			}
			obj.updateBBPosition(fpos);
			for (const [, objects] of Scene.Map.current.objectsSpatialHash)
				for (const object of objects)
					if (object != obj)
						for (const mesh of object.meshBoundingBox)
							if (Manager.Collisions.obbVSobb(obj.meshBoundingBox[i].geometry, mesh.geometry))
								return (vy <= 0) ? getMeshLowestVertices(mesh, true)[0].y : (obj.position.y - bbVertices[0].y + getMeshLowestVertices(mesh)[0].y);
		}
	}
	return obj.position.y + vy;
}

function moveVertical(obj, vy)
{
	if (obj.jumpPlugin_fixedVelocityEnabled && !obj.jumpPlugin_jumpFlag)
		vy = obj.jumpPlugin_fixedVelocity;
	if (obj.jumpPlugin_overrideJump)
	{
		vy = obj.jumpPlugin_overrideJump;
		obj.jumpPlugin_overrideJump = 0;
	}
	if (vy <= 0)
	{
		obj.jumpPlugin_jumpFlag = false;
		obj.jumpPlugin_fallFlag = true;
	}
	const prevY = obj.position.y;
	const g = obj.jumpPlugin_selfGravityEnabled ? obj.jumpPlugin_selfGravity : jumpPlugin_gravity;
	obj.position.setY(getFutureYPos(obj, vy));
	obj.updateBBPosition(obj.position);
	if (obj.position.y != prevY)
		setTimeout(moveVertical, timeout, obj, vy - g, vy);
	else if ((g < 0) ? (vy < 0) : (vy > 0))
		setTimeout(moveVertical, timeout, obj, -g, 0);
	else
		obj.jumpPlugin_fallFlag = false;
}

function isAirborne(obj)
{
	return obj.jumpPlugin_fallFlag || obj.jumpPlugin_jumpFlag;// || getFuturePosition(obj, -1) != obj.position.y;
}

Manager.Plugins.registerCommand(pluginName, "Jump", (id, peak) =>
{
	Core.MapObject.search(id, (result) =>
	{
		const gravity = result.object.jumpPlugin_selfGravityEnabled ? result.object.jumpPlugin_selfGravity : jumpPlugin_gravity;
		if (!isAirborne(result.object))
		{
			result.object.jumpPlugin_jumpFlag = true;
			result.object.jumpPlugin_fallFlag = false;
			// consider v² = v0² + 2aΔs. we want to find v0. a = -gravity, Δs = peak, v = 0. then: v0 = √(2 * peak * gravity)
			setTimeout(moveVertical, 1, result.object, Math.sqrt(2 * peak * gravity));
		}
		else
			result.object.jumpPlugin_overrideJump = Math.sqrt(2 * peak * gravity);
	}, Core.ReactionInterpreter.currentObject);
});

Manager.Plugins.registerCommand(pluginName, "Fall", (id) =>
{
	Core.MapObject.search(id, (result) =>
	{
		if (!isAirborne(result.object))
		{
			result.object.jumpPlugin_fallFlag = true;
			setTimeout(moveVertical, 1, result.object, -0.01);
		}
	}, Core.ReactionInterpreter.currentObject);
});

Manager.Plugins.registerCommand(pluginName, "Enable air movement", (id, enable) =>
{
	Core.MapObject.search(id, (result) =>
	{
		result.object.ignoreFloor = enable;
	}, Core.ReactionInterpreter.currentObject);
});

Manager.Plugins.registerCommand(pluginName, "Set fixed velocity", (id, enable, value) =>
{
	Core.MapObject.search(id, (result) =>
	{
		result.object.jumpPlugin_fixedVelocity = value;
		result.object.jumpPlugin_fixedVelocityEnabled = enable;
	}, Core.ReactionInterpreter.currentObject);	
});

Manager.Plugins.registerCommand(pluginName, "Set gravity", (value) =>
{
	jumpPlugin_gravity = value / 1000;
});

Manager.Plugins.registerCommand(pluginName, "Set individual gravity", (id, enable, value) =>
{
	Core.MapObject.search(id, (result) =>
	{
		result.object.jumpPlugin_selfGravity = value / 1000;
		result.object.jumpPlugin_selfGravityEnabled = enable;
	}, Core.ReactionInterpreter.currentObject);	
});

Manager.Plugins.registerCommand(pluginName, "Move", (id, x, z, withCamera) =>
{
	if (x != 0 || z != 0)
	{
		Core.MapObject.search(id, (result) =>
		{
			if (!!result)
			{
				const angle = Math.atan2(-z, x) * 180 / Math.PI;
				const dist = Math.min(1, result.object.speed.getValue() * Core.MapObject.SPEED_NORMAL * Manager.Stack.averageElapsedTime);
				const moveX = dist * Math.cos(angle * Math.PI / 180);
				const moveZ = dist * Math.sin(angle * Math.PI / 180);
				const direction = withCamera ? Scene.Map.current.camera.horizontalAngle : -90;
				const prevX = result.object.position.x;
				const prevZ = result.object.position.z;
				result.object.move(Common.ORIENTATION.SOUTH, moveX, 270 + direction, withCamera);
				result.object.move(Common.ORIENTATION.SOUTH, moveZ, 180 + direction, withCamera);
				if (prevX == result.object.position.x && prevZ == result.object.position.z)
				{
					const px = 1.0 / Data.Systems.SQUARE_SIZE;
					result.object.position.setY(result.object.position.y + px);
					result.object.move(Common.ORIENTATION.SOUTH, moveX, 270 + direction, withCamera);
					result.object.move(Common.ORIENTATION.SOUTH, moveZ, 180 + direction, withCamera);
					result.object.position.setY(getFutureYPos(result.object, -px, true));
				}
				if (!result.object.currentStateInstance.directionFix)
				{
					if (withCamera)
						result.object.lookAt(Common.Mathf.mod(Math.round(180 - angle / 90) + Scene.Map.current.camera.getMapOrientation() - 3, 4));
					else
						result.object.lookAt(Common.Mathf.mod(Math.round(180 - angle / 90) - 1, 4));
				}
				if ((prevX != result.object.position.x || prevZ != result.object.position.z) && result.object == Scene.Map.current.hero && !isAirborne(result.object))
					Scene.Map.current.mapProperties.checkRandomBattle();
			}
		}, Core.ReactionInterpreter.currentObject);
	}
});
