/**
 * WWTP Design 3D — Bộ Điều khiển Góc nhìn Thứ 1 (First-Person Engineer Simulator v10.0)
 *  - Tầm mắt kỹ sư y = 1.75m tại lối vào Cổng chính, nhìn trực diện toàn sân trạm XLNT.
 *  - Máy tính: W A S D / Phím mũi tên để đi bộ (+ Shift chạy nhanh), nhấn giữ kéo chuột xoay 360°.
 *    Phím E được giải phóng hoàn toàn cho Tương tác (Thiết kế bể / Lấy & Lắp ống / Đè nút sửa sự cố)!
 *  - Điện thoại: Joystick ảo góc dưới trái để đi bộ + vuốt vùng phải màn hình (đa điểm pointerId) xoay 360°.
 *  - Va chạm AABB động đồng bộ 100% với kích thước 3D thực tế (liveTankBoundsMap): khi bể phình to,
 *    tự đẩy nhẹ kỹ sư ra khỏi vùng bể để không bao giờ đi xuyên bể.
 *  - Không rò rỉ Event Listener khi chuyển Pha Thiết kế <-> Pha Vận hành <-> Toàn cảnh.
 */
import * as THREE from 'three';
import {
  FIXED_PORTALS,
  FIXED_UTILITIES,
  footprintToWorld,
  getObstaclesForLevel,
  getRotatedDimensions,
} from '../../sandbox/gridConfig.js';

export const FP_EYE_HEIGHT = 1.75;
export const FP_PLAYER_RADIUS = 0.34;
export const FP_WALK_SPEED = 4.5;
export const FP_SPRINT_SPEED = 6.6;
export const FP_MAX_PITCH = THREE.MathUtils.degToRad(72);

// Khuôn viên đi bộ an toàn bên trong hàng rào Trạm XLNT & lối đi tuần tra (không rơi xuống sông)
export const FP_COMPOUND_BOUNDS = {
  minX: -14.72,
  maxX: 13.46,
  minZ: -12.32,
  maxZ: 9.85,
};

// Điểm xuất phát: Ngay lối vào Cổng chính cạnh Chốt bảo vệ, hướng nhìn vào toàn bộ sân bể
export const FP_START_POSE = {
  x: -6.8,
  y: FP_EYE_HEIGHT,
  z: 9.25,
  yaw: Math.atan2(5.2, 9.75) * -1,
  pitch: -0.05,
};

/**
 * Xây dựng danh sách hộp va chạm AABB 2D (XZ) đồng bộ 100% theo kích thước 3D thực tế của bể.
 */
export function buildWalkthroughColliders(
  placedTanks = [],
  levelId = 'L1_DOMESTIC',
  liveTankBoundsMap = null
) {
  const boxes = [];

  // 1) Các bể đã đặt — ưu tiên hộp kích thước 3D thực tế (liveTankBoundsMap) khi bể phình to/thu nhỏ!
  if (Array.isArray(placedTanks)) {
    for (let i = 0; i < placedTanks.length; i += 1) {
      const tank = placedTanks[i];
      if (!tank) continue;
      const liveBox = liveTankBoundsMap?.get?.(tank.id);
      if (liveBox && Number.isFinite(liveBox.halfW) && Number.isFinite(liveBox.halfD)) {
        boxes.push({
          id: tank.id,
          kind: 'tank',
          minX: liveBox.cx - liveBox.halfW,
          maxX: liveBox.cx + liveBox.halfW,
          minZ: liveBox.cz - liveBox.halfD,
          maxZ: liveBox.cz + liveBox.halfD,
          cx: liveBox.cx,
          cz: liveBox.cz,
          halfW: liveBox.halfW,
          halfD: liveBox.halfD,
        });
      } else {
        const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
        const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
        const halfW = fp.width * 0.42;
        const halfD = fp.depth * 0.42;
        boxes.push({
          id: tank.id,
          kind: 'tank',
          minX: fp.x - halfW,
          maxX: fp.x + halfW,
          minZ: fp.z - halfD,
          maxZ: fp.z + halfD,
          cx: fp.x,
          cz: fp.z,
          halfW,
          halfD,
        });
      }
    }
  }

  // 2) Hố thu VÀO & Cửa xả RA SÔNG
  ['IN', 'OUT'].forEach((pid) => {
    const p = FIXED_PORTALS[pid];
    if (!p) return;
    const fp = footprintToWorld(p.col, p.row, p.gridW, p.gridD);
    boxes.push({
      id: pid,
      kind: 'portal',
      minX: fp.x - (fp.width * 0.5 - 0.12),
      maxX: fp.x + (fp.width * 0.5 - 0.12),
      minZ: fp.z - (fp.depth * 0.5 - 0.14),
      maxZ: fp.z + (fp.depth * 0.5 - 0.14),
    });
  });

  // 3) Trạm Thổi khí & Trạm Hóa chất mép Bắc
  ['BLOWER', 'CHEM'].forEach((uid) => {
    const u = FIXED_UTILITIES[uid];
    if (!u) return;
    const hw = u.width * 0.48;
    const hd = u.depth * 0.48;
    boxes.push({
      id: uid,
      kind: 'utility',
      minX: u.worldX - hw,
      maxX: u.worldX + hw,
      minZ: u.worldZ - hd,
      maxZ: u.worldZ + hd,
    });
  });

  // 4) Bốt gác Bảo vệ sát cổng chính
  boxes.push({
    id: 'GUARD_BOOTH',
    kind: 'booth',
    minX: -3.78 - 0.84,
    maxX: -3.78 + 0.84,
    minZ: 9.17 - 0.78,
    maxZ: 9.17 + 0.78,
  });

  // 5) Chướng ngại vật cố định (Màn 6)
  const obsList = getObstaclesForLevel(levelId);
  for (let i = 0; i < obsList.length; i += 1) {
    const obs = obsList[i];
    const fp = footprintToWorld(obs.col, obs.row, obs.gridW, obs.gridD);
    const hw = fp.width * 0.45;
    const hd = fp.depth * 0.45;
    boxes.push({
      id: `obs-${i}`,
      kind: 'obstacle',
      minX: fp.x - hw,
      maxX: fp.x + hw,
      minZ: fp.z - hd,
      maxZ: fp.z + hd,
    });
  }

  return boxes;
}

/**
 * Kiểm tra & giải phóng va chạm AABB có trượt mượt dọc cạnh bể (Axis-Separated Sliding).
 */
export function resolveWalkthroughPosition(curX, curZ, targetX, targetZ, colliders = [], radius = FP_PLAYER_RADIUS) {
  let x = Math.max(FP_COMPOUND_BOUNDS.minX, Math.min(FP_COMPOUND_BOUNDS.maxX, targetX));
  let z = Math.max(FP_COMPOUND_BOUNDS.minZ, Math.min(FP_COMPOUND_BOUNDS.maxZ, curZ));

  for (let i = 0; i < colliders.length; i += 1) {
    const b = colliders[i];
    const minX = b.minX - radius;
    const maxX = b.maxX + radius;
    const minZ = b.minZ - radius;
    const maxZ = b.maxZ + radius;

    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      if (curX <= minX) {
        x = minX;
      } else if (curX >= maxX) {
        x = maxX;
      } else {
        x = x - minX < maxX - x ? minX : maxX;
      }
    }
  }
  x = Math.max(FP_COMPOUND_BOUNDS.minX, Math.min(FP_COMPOUND_BOUNDS.maxX, x));

  z = Math.max(FP_COMPOUND_BOUNDS.minZ, Math.min(FP_COMPOUND_BOUNDS.maxZ, targetZ));
  for (let i = 0; i < colliders.length; i += 1) {
    const b = colliders[i];
    const minX = b.minX - radius;
    const maxX = b.maxX + radius;
    const minZ = b.minZ - radius;
    const maxZ = b.maxZ + radius;

    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      if (curZ <= minZ) {
        z = minZ;
      } else if (curZ >= maxZ) {
        z = maxZ;
      } else {
        z = z - minZ < maxZ - z ? minZ : maxZ;
      }
    }
  }
  z = Math.max(FP_COMPOUND_BOUNDS.minZ, Math.min(FP_COMPOUND_BOUNDS.maxZ, z));

  return { x, z };
}

/**
 * Tìm bể gần nhất trong bán kính maxDist, ưu tiên bể nằm trong hướng mắt nhìn.
 */
export function findNearestTankWithinRadius(
  px,
  pz,
  yaw,
  placedTanks = [],
  maxDist = 5.0,
  liveTankBoundsMap = null
) {
  if (!Array.isArray(placedTanks) || placedTanks.length === 0) return null;

  const lookX = -Math.sin(yaw);
  const lookZ = -Math.cos(yaw);

  let bestTankId = null;
  let bestScore = Infinity;
  let bestEdgeDist = Infinity;

  for (let i = 0; i < placedTanks.length; i += 1) {
    const tank = placedTanks[i];
    if (!tank) continue;
    const liveBox = liveTankBoundsMap?.get?.(tank.id);
    let cx;
    let cz;
    let hw;
    let hd;
    if (liveBox) {
      cx = liveBox.cx;
      cz = liveBox.cz;
      hw = liveBox.halfW;
      hd = liveBox.halfD;
    } else {
      const dims = getRotatedDimensions(tank.moduleType, tank.rotationDeg);
      const fp = footprintToWorld(tank.col, tank.row, dims.gridW, dims.gridD);
      cx = fp.x;
      cz = fp.z;
      hw = fp.width * 0.45;
      hd = fp.depth * 0.45;
    }

    const dxEdge = Math.max(0, Math.abs(px - cx) - hw);
    const dzEdge = Math.max(0, Math.abs(pz - cz) - hd);
    const edgeDist = Math.hypot(dxEdge, dzEdge);

    if (edgeDist > maxDist) continue;

    const toCenterX = cx - px;
    const toCenterZ = cz - pz;
    const centerLen = Math.max(0.01, Math.hypot(toCenterX, toCenterZ));
    const dot = (toCenterX / centerLen) * lookX + (toCenterZ / centerLen) * lookZ;

    const score = edgeDist - dot * 1.15;
    if (score < bestScore) {
      bestScore = score;
      bestTankId = tank.id;
      bestEdgeDist = edgeDist;
    }
  }

  return bestTankId ? { tankId: bestTankId, distanceM: Math.round(bestEdgeDist * 10) / 10 } : null;
}

/**
 * Tạo Controller quản lý Góc nhìn Thứ 1 không rò rỉ Event Listener.
 */
export function createFirstPersonController({
  camera,
  domElement,
  windowTarget = typeof window !== 'undefined' ? window : null,
  onExitRequest,
  onNearbyTankChange,
} = {}) {
  let isEnabled = false;
  let isPaused = false;
  let controlMode = 'first_person'; // 'first_person' | 'overview'
  let posX = FP_START_POSE.x;
  let posZ = FP_START_POSE.z;
  let yaw = FP_START_POSE.yaw;
  let pitch = FP_START_POSE.pitch;
  let walkCycle = 0;
  let currentBobOffset = 0;
  let movingNow = false;

  let enterTween = null;
  let lookTween = null;

  const pressedKeys = new Set();
  const joystickVec = { x: 0, y: 0 };

  let lookPointerId = null;
  let lastLookX = 0;
  let lastLookY = 0;
  let lastReportedTankId = null;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpCamDir = new THREE.Vector3();

  const applyCameraTransform = (yPos = FP_EYE_HEIGHT + currentBobOffset) => {
    if (!camera) return;
    camera.position.set(posX, yPos, posZ);
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  };

  const handleKeyDown = (e) => {
    if (!isEnabled) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code || e.key;
    if (code === 'Escape' || e.key === 'Escape') {
      if (controlMode === 'first_person') {
        e.preventDefault?.();
        onExitRequest?.();
      }
      return;
    }
    if (isPaused) return;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      if (code.startsWith('Arrow')) e.preventDefault?.();
      pressedKeys.add(code);
    }
  };

  const handleKeyUp = (e) => {
    const code = e.code || e.key;
    pressedKeys.delete(code);
  };

  const handleWindowBlur = () => {
    pressedKeys.clear();
    lookPointerId = null;
    joystickVec.x = 0;
    joystickVec.y = 0;
  };

  const handlePointerDown = (e) => {
    if (!isEnabled || isPaused || controlMode !== 'first_person') return;
    if (lookPointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;

    // Trên cảm ứng: bỏ qua vùng Joystick góc dưới bên trái
    if (e.pointerType === 'touch' && domElement?.getBoundingClientRect) {
      const rect = domElement.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      if (relX < rect.width * 0.4 && relY > rect.height * 0.55) {
        return;
      }
    }

    lookTween = null;
    lookPointerId = e.pointerId;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
  };

  const handlePointerMove = (e) => {
    if (!isEnabled || isPaused || controlMode !== 'first_person') return;
    if (lookPointerId === null || e.pointerId !== lookPointerId) return;

    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;

    const sens = e.pointerType === 'touch' ? 0.0054 : 0.0044;
    yaw -= dx * sens;
    pitch = Math.max(-FP_MAX_PITCH, Math.min(FP_MAX_PITCH, pitch - dy * sens));
  };

  const handlePointerUp = (e) => {
    if (lookPointerId !== null && e.pointerId === lookPointerId) {
      lookPointerId = null;
    }
  };

  function enable({ resetPose = true, smoothFromCamera = true, mode = 'first_person' } = {}) {
    controlMode = mode === 'overview' ? 'overview' : 'first_person';
    if (resetPose) {
      posX = FP_START_POSE.x;
      posZ = FP_START_POSE.z;
      yaw = FP_START_POSE.yaw;
      pitch = FP_START_POSE.pitch;
      walkCycle = 0;
      currentBobOffset = 0;
    }

    if (controlMode === 'first_person') {
      if (smoothFromCamera && camera) {
        euler.set(pitch, yaw, 0, 'YXZ');
        const targetQuat = new THREE.Quaternion().setFromEuler(euler);
        enterTween = {
          t: 0,
          dur: 0.55,
          fromPos: camera.position.clone(),
          fromQuat: camera.quaternion.clone(),
          toPos: new THREE.Vector3(posX, FP_EYE_HEIGHT, posZ),
          toQuat: targetQuat,
        };
      } else {
        enterTween = null;
        applyCameraTransform(FP_EYE_HEIGHT);
      }
    } else {
      enterTween = null;
      lookTween = null;
    }

    if (isEnabled) return;
    isEnabled = true;
    pressedKeys.clear();
    lookPointerId = null;
    joystickVec.x = 0;
    joystickVec.y = 0;

    if (windowTarget) {
      windowTarget.addEventListener('keydown', handleKeyDown);
      windowTarget.addEventListener('keyup', handleKeyUp);
      windowTarget.addEventListener('blur', handleWindowBlur);
      windowTarget.addEventListener('pointerup', handlePointerUp);
      windowTarget.addEventListener('pointercancel', handlePointerUp);
    }
    if (domElement) {
      domElement.addEventListener('pointerdown', handlePointerDown);
      domElement.addEventListener('pointermove', handlePointerMove);
    }
  }

  function setControlMode(nextMode = 'first_person', { smoothFromCamera = false } = {}) {
    const resolved = nextMode === 'overview' ? 'overview' : 'first_person';
    controlMode = resolved;
    lookPointerId = null;
    lookTween = null;

    if (!isEnabled) {
      enable({ resetPose: false, smoothFromCamera, mode: resolved });
      return;
    }

    if (resolved === 'first_person') {
      if (smoothFromCamera && camera) {
        euler.set(pitch, yaw, 0, 'YXZ');
        const targetQuat = new THREE.Quaternion().setFromEuler(euler);
        enterTween = {
          t: 0,
          dur: 0.45,
          fromPos: camera.position.clone(),
          fromQuat: camera.quaternion.clone(),
          toPos: new THREE.Vector3(posX, FP_EYE_HEIGHT, posZ),
          toQuat: targetQuat,
        };
      } else {
        enterTween = null;
        applyCameraTransform(FP_EYE_HEIGHT);
      }
    } else {
      enterTween = null;
    }
  }

  function disable() {
    if (!isEnabled) return;
    isEnabled = false;
    enterTween = null;
    lookTween = null;
    pressedKeys.clear();
    lookPointerId = null;
    joystickVec.x = 0;
    joystickVec.y = 0;
    movingNow = false;

    if (lastReportedTankId !== null) {
      lastReportedTankId = null;
      onNearbyTankChange?.(null);
    }

    if (windowTarget) {
      windowTarget.removeEventListener('keydown', handleKeyDown);
      windowTarget.removeEventListener('keyup', handleKeyUp);
      windowTarget.removeEventListener('blur', handleWindowBlur);
      windowTarget.removeEventListener('pointerup', handlePointerUp);
      windowTarget.removeEventListener('pointercancel', handlePointerUp);
    }
    if (domElement) {
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointermove', handlePointerMove);
    }
  }

  function setPaused(paused) {
    isPaused = Boolean(paused);
    if (isPaused) {
      pressedKeys.clear();
      lookPointerId = null;
      joystickVec.x = 0;
      joystickVec.y = 0;
      movingNow = false;
    }
  }

  function setJoystickInput(nx = 0, ny = 0) {
    if (isPaused) {
      joystickVec.x = 0;
      joystickVec.y = 0;
      return;
    }
    joystickVec.x = Math.max(-1, Math.min(1, Number(nx) || 0));
    joystickVec.y = Math.max(-1, Math.min(1, Number(ny) || 0));
  }

  function lookAtWorldPoint(tx, ty = 1.2, tz = 0) {
    const dx = tx - posX;
    const dz = tz - posZ;
    const horiz = Math.max(0.2, Math.hypot(dx, dz));
    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(ty - FP_EYE_HEIGHT, horiz)));
    // Chuẩn hóa góc xoay ngắn nhất
    let dyaw = ((targetYaw - yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    lookTween = {
      t: 0,
      dur: 0.35,
      fromYaw: yaw,
      toYaw: yaw + dyaw,
      fromPitch: pitch,
      toPitch: targetPitch,
    };
  }

  function update(dt, { placedTanks = [], levelId = 'L1_DOMESTIC', liveTankBoundsMap = null, overviewCamera = null } = {}) {
    if (!isEnabled) return;

    const isFP = controlMode === 'first_person';

    if (isFP && enterTween && camera) {
      enterTween.t += dt / enterTween.dur;
      const p = Math.min(1, enterTween.t);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(enterTween.fromPos, enterTween.toPos, ease);
      camera.quaternion.slerpQuaternions(enterTween.fromQuat, enterTween.toQuat, ease);
      if (p >= 1) {
        enterTween = null;
        applyCameraTransform(FP_EYE_HEIGHT);
      }
      return;
    }

    if (isFP && lookTween) {
      lookTween.t += dt / lookTween.dur;
      const p = Math.min(1, lookTween.t);
      const ease = 1 - Math.pow(1 - p, 3);
      yaw = lookTween.fromYaw + (lookTween.toYaw - lookTween.fromYaw) * ease;
      pitch = lookTween.fromPitch + (lookTween.toPitch - lookTween.fromPitch) * ease;
      if (p >= 1) lookTween = null;
    }

    const colliders = buildWalkthroughColliders(placedTanks, levelId, liveTankBoundsMap);

    let forwardInput = isPaused ? 0 : joystickVec.y;
    let strafeInput = isPaused ? 0 : joystickVec.x;

    if (!isPaused) {
      if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) forwardInput += 1;
      if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) forwardInput -= 1;
      if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) strafeInput += 1;
      if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) strafeInput -= 1;
    }

    const inputLen = Math.hypot(forwardInput, strafeInput);
    if (inputLen > 1) {
      forwardInput /= inputLen;
      strafeInput /= inputLen;
    }

    movingNow = inputLen > 0.04;
    const isSprinting = !isPaused && (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight'));
    const moveSpeed = isSprinting ? FP_SPRINT_SPEED : FP_WALK_SPEED;

    if (movingNow) {
      let fwdX;
      let fwdZ;
      let rightX;
      let rightZ;

      if (isFP) {
        fwdX = -Math.sin(yaw);
        fwdZ = -Math.cos(yaw);
        rightX = Math.cos(yaw);
        rightZ = -Math.sin(yaw);
      } else {
        // Ở góc nhìn Toàn cảnh: WASD/Joystick di chuyển trực quan theo hướng nhìn hiện tại của camera toàn cảnh!
        fwdX = 0;
        fwdZ = -1;
        const refCam = overviewCamera || camera;
        if (refCam) {
          refCam.getWorldDirection(tmpCamDir);
          tmpCamDir.y = 0;
          if (tmpCamDir.lengthSq() > 1e-4) {
            tmpCamDir.normalize();
            fwdX = tmpCamDir.x;
            fwdZ = tmpCamDir.z;
          }
        }
        rightX = -fwdZ;
        rightZ = fwdX;
      }

      const moveWorldX = (fwdX * forwardInput + rightX * strafeInput) * moveSpeed * dt;
      const moveWorldZ = (fwdZ * forwardInput + rightZ * strafeInput) * moveSpeed * dt;

      // Khi chạy ở góc nhìn Toàn cảnh -> xoay mượt nhân vật hướng mặt theo chiều chạy
      if (!isFP && Math.hypot(moveWorldX, moveWorldZ) > 1e-4) {
        const targetYaw = Math.atan2(-moveWorldX, -moveWorldZ);
        let dyaw = ((targetYaw - yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (dyaw < -Math.PI) dyaw += Math.PI * 2;
        yaw += dyaw * Math.min(1, dt * 13);
      }

      const resolved = resolveWalkthroughPosition(
        posX,
        posZ,
        posX + moveWorldX,
        posZ + moveWorldZ,
        colliders,
        FP_PLAYER_RADIUS
      );
      posX = resolved.x;
      posZ = resolved.z;

      walkCycle += dt * (isSprinting ? 12.2 : 9.0) * Math.min(1, inputLen);
      const targetBob = Math.sin(walkCycle) * 0.04;
      currentBobOffset += (targetBob - currentBobOffset) * Math.min(1, dt * 16);
    } else {
      // Nếu bể bên cạnh vừa nở to chạm vào người chơi -> đẩy nhẹ ra ngoài hộp va chạm AABB ngay!
      const pushed = resolveWalkthroughPosition(posX, posZ, posX, posZ, colliders, FP_PLAYER_RADIUS);
      posX += (pushed.x - posX) * Math.min(1, dt * 14);
      posZ += (pushed.z - posZ) * Math.min(1, dt * 14);
      currentBobOffset += (0 - currentBobOffset) * Math.min(1, dt * 10);
    }

    if (isFP && camera) {
      applyCameraTransform(FP_EYE_HEIGHT + currentBobOffset);
    }

    const nearInfo = findNearestTankWithinRadius(posX, posZ, yaw, placedTanks, 5.0, liveTankBoundsMap);
    const nextTankId = nearInfo?.tankId || null;
    if (nextTankId !== lastReportedTankId) {
      lastReportedTankId = nextTankId;
      onNearbyTankChange?.(nearInfo);
    }
  }

  function dispose() {
    disable();
  }

  return {
    enable,
    disable,
    dispose,
    update,
    setPaused,
    setControlMode,
    setJoystickInput,
    lookAtWorldPoint,
    isActive: () => isEnabled,
    getControlMode: () => controlMode,
    getPosition: () => ({
      x: posX,
      y: FP_EYE_HEIGHT + currentBobOffset,
      z: posZ,
      yaw,
      pitch,
      isMoving: movingNow,
      walkCycle,
    }),
  };
}
