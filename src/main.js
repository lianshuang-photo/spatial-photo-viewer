import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';

// DOM元素
const canvasContainer = document.getElementById('canvas-container');
const loading = document.getElementById('loading');
const intensitySlider = document.getElementById('intensitySlider');
const intensityValue = document.getElementById('intensityValue');
const scaleValue = document.getElementById('scaleValue');

// 2D控制器
const xyController = document.getElementById('xy-controller');
const xyJoystick = document.getElementById('xy-joystick');
const camPosXValue = document.getElementById('camPosXValue');
const camPosYValue = document.getElementById('camPosYValue');

// Z轴控制
const camPosZSlider = document.getElementById('camPosZSlider');
const camPosZValue = document.getElementById('camPosZValue');

const resetBtn = document.getElementById('resetBtn');
const autoAdjustBtn = document.getElementById('autoAdjustBtn');
const loadFileBtn = document.getElementById('loadFileBtn');
const fileInput = document.getElementById('fileInput');
const status = document.getElementById('status');

// 陀螺仪控制元素
const gyroToggleBtn = document.getElementById('gyroToggleBtn');
const gyroSensitivityGroup = document.getElementById('gyroSensitivityGroup');
const gyroSensitivitySlider = document.getElementById('gyroSensitivitySlider');
const gyroSensitivityValue = document.getElementById('gyroSensitivityValue');

// 场景信息显示元素
const sceneBounds = document.getElementById('sceneBounds');
const sceneCenter = document.getElementById('sceneCenter');
const minZDisplay = document.getElementById('minZ');
const orbitZDisplay = document.getElementById('orbitZ');

// 边缘处理
const cropBars = document.querySelectorAll('.crop-bar');
const edgeToggleBtns = document.querySelectorAll('.edge-toggle-btn');
const viewerFrame = document.querySelector('.viewer-frame');

// 状态变量
let viewer = null;
let currentScale = 9.0;
let currentIntensity = 0.5;
let currentPlyPath = '/sharp_1771167651730.ply';
let isLoading = false;
let edgeMode = 'crop'; // 'crop' | 'fov'
let baseFOV = null;
let savedCamPosZ = null; // FOV 模式切换前保存的 Z 值

// 简易性能统计
let perfStats = {
  renderCount: 0,
  frameCount: 0,
  lastFPSUpdate: performance.now(),
  gyroEventCount: 0,
  interpFrameCount: 0
};

// Bounding box debounce
let bbTimeout = null;

// 陀螺仪平滑插值
let targetCamPos = { x: 0, y: 0, z: 0.5 };
let currentCamPos = { x: 0, y: 0, z: 0.5 };
let isInterpolating = false;
let interpAnimationId = null;

// 相机参数
let camPos = { x: 0, y: 0, z: 0.5 };
let lookAt = { x: 0, y: 0, z: 0 };

// 2D控制器状态
let isDragging = false;
let xyRange = 0.4;

// 陀螺仪状态
let gyroEnabled = false;
let gyroSensitivity = 1.0;
let gyroBaseOrientation = { beta: 0, gamma: 0 };

// 性能监控（每秒输出一次到控制台）
function updatePerfMonitor() {
  const now = performance.now();
  const delta = now - perfStats.lastFPSUpdate;
  if (delta >= 1000) {
    const fps = Math.round((perfStats.frameCount * 1000) / delta);
    const gyroHz = Math.round((perfStats.gyroEventCount * 1000) / delta);
    console.log(`FPS: ${fps} | 渲染: ${perfStats.renderCount} | 陀螺仪: ${gyroHz}Hz | 插值帧: ${perfStats.interpFrameCount}`);
    perfStats.frameCount = 0;
    perfStats.gyroEventCount = 0;
    perfStats.lastFPSUpdate = now;
  }
}

// 平滑插值函数（easeOutCubic）
function lerp(start, end, t) {
  const eased = 1 - Math.pow(1 - t, 3);
  return start + (end - start) * eased;
}

// 插值动画循环
function interpolateCamera() {
  if (!isInterpolating) return;

  const lerpFactor = 0.15;
  currentCamPos.x = lerp(currentCamPos.x, targetCamPos.x, lerpFactor);
  currentCamPos.y = lerp(currentCamPos.y, targetCamPos.y, lerpFactor);

  if (Math.abs(targetCamPos.x - currentCamPos.x) < 0.001 &&
      Math.abs(targetCamPos.y - currentCamPos.y) < 0.001) {
    currentCamPos.x = targetCamPos.x;
    currentCamPos.y = targetCamPos.y;
    isInterpolating = false;
    return;
  }

  camPos.x = currentCamPos.x;
  camPos.y = currentCamPos.y;

  if (viewer && viewer.camera) {
    viewer.camera.position.set(camPos.x, camPos.y, camPos.z);
    viewer.camera.updateProjectionMatrix();
    if (viewer.update && viewer.render) {
      viewer.update();
      viewer.render();
      perfStats.renderCount++;
      perfStats.interpFrameCount++;
      perfStats.frameCount++;
    }
  }

  // 更新UI
  const joystickX = ((camPos.x / xyRange) + 1) * 50;
  const joystickY = ((-camPos.y / xyRange) + 1) * 50;
  xyJoystick.style.left = joystickX + '%';
  xyJoystick.style.top = joystickY + '%';
  camPosXValue.textContent = camPos.x.toFixed(2);
  camPosYValue.textContent = camPos.y.toFixed(2);

  interpAnimationId = requestAnimationFrame(interpolateCamera);
}

function startInterpolation() {
  if (!isInterpolating) {
    isInterpolating = true;
    perfStats.interpFrameCount = 0;
    interpolateCamera();
  }
}

// 初始化viewer
async function initViewer() {
  try {
    viewer = new GaussianSplats3D.Viewer({
      rootElement: canvasContainer,
      cameraUp: [0, 1, 0],
      initialCameraPosition: [camPos.x, camPos.y, camPos.z],
      initialCameraLookAt: [lookAt.x, lookAt.y, lookAt.z],
      sphericalHarmonicsDegree: 0,
      gpuAcceleratedSort: false,
      sharedMemoryForWorkers: false,
      enableSIMDInSort: false,
      integerBasedSort: false,
      optimizeSplatData: false,
      freeIntermediateSplatData: false,
      logLevel: GaussianSplats3D.LogLevel.Info,
      useBuiltInControls: false,
    });

    viewer.init();

    if (viewer.renderer) {
      viewer.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    }

    await loadSplatScene(currentPlyPath);

    if (viewer.camera) {
      viewer.camera.near = 0.01;
      viewer.camera.far = 10000;
      viewer.camera.updateProjectionMatrix();
      baseFOV = viewer.camera.fov;
    }

    if (viewer.controls) {
      viewer.controls.enabled = false;
    }

    viewer.update();
    viewer.render();

    setInterval(updatePerfMonitor, 1000);
  } catch (err) {
    console.error('初始化失败:', err);
    showStatus('初始化失败: ' + err.message, 'error');
    loading.innerHTML = '<div style="color: #ff6b6b;">初始化失败<br>' + err.message + '</div>';
  }
}

// 加载splat场景
async function loadSplatScene(plyPath) {
  try {
    if (isLoading) return;
    isLoading = true;

    showStatus('加载中...', '');
    loading.style.display = 'flex';

    await viewer.addSplatScene(plyPath, {
      scale: [currentScale, currentScale, currentScale],
      rotation: [1, 0, 0, 0],
      splatAlphaRemovalThreshold: 5,
      showLoadingUI: false,
      progressiveLoad: false
    });

    loading.style.display = 'none';
    viewer.start();

    setTimeout(() => {
      adjustCameraToSceneBounds();
      updateIntensity(currentIntensity);
    }, 500);

    showStatus('加载成功', 'success');
    isLoading = false;
  } catch (err) {
    console.error('加载失败:', err);
    showStatus('加载失败，请使用"加载文件"按钮选择 PLY 文件', 'error');
    loading.innerHTML = '<div style="color: #888; font-size: 12px;">加载失败<br><span style="font-size: 11px; color: #666;">请点击控制面板中的"加载文件"</span></div>';
    isLoading = false;
  }
}

// 根据场景边界调整相机
function adjustCameraToSceneBounds() {
  if (!viewer || !viewer.splatMesh) return;

  try {
    const mesh = viewer.splatMesh;
    if (!mesh.geometry || !mesh.geometry.boundingBox) return;

    const bbox = mesh.geometry.boundingBox;
    const center = {
      x: (bbox.min.x + bbox.max.x) / 2,
      y: (bbox.min.y + bbox.max.y) / 2,
      z: (bbox.min.z + bbox.max.z) / 2
    };
    const size = {
      x: bbox.max.x - bbox.min.x,
      y: bbox.max.y - bbox.min.y,
      z: bbox.max.z - bbox.min.z
    };

    const minZ = center.z - size.z / 2;
    const orbitZ = minZ * 1.5;

    // 更新UI显示
    sceneBounds.textContent = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`;
    sceneCenter.textContent = `(${center.x.toFixed(2)}, ${center.y.toFixed(2)}, ${center.z.toFixed(2)})`;
    minZDisplay.textContent = minZ.toFixed(2);
    orbitZDisplay.textContent = orbitZ.toFixed(2);

    lookAt.z = orbitZ;

    // 调整相机Z位置（确保在场景前方）
    if (camPos.z < minZ) {
      camPos.z = minZ * 0.5;
      camPosZSlider.value = camPos.z;
      camPosZValue.textContent = camPos.z.toFixed(2);
    }

    updateCamera();
  } catch (err) {
    console.error('调整相机失败:', err);
  }
}

// 更新相机
function updateCamera() {
  if (!viewer || !viewer.camera) return;

  viewer.camera.position.set(camPos.x, camPos.y, camPos.z);
  viewer.camera.updateProjectionMatrix();

  if (viewer.update && viewer.render) {
    viewer.update();
    viewer.render();
    perfStats.renderCount++;
    perfStats.frameCount++;
  }
}

// 显示状态信息
function showStatus(message, type = '') {
  status.textContent = message;
  status.className = 'status ' + type;
}

// 根据效果强度计算scale和XY范围
function updateIntensity(intensity) {
  const scaledIntensity = Math.pow(intensity, 1.5);
  currentScale = 16 - scaledIntensity * 14;
  xyRange = 0.1 + scaledIntensity * 0.6;

  scaleValue.textContent = currentScale.toFixed(1);

  if (intensity < 0.3) {
    intensityValue.textContent = '细腻';
  } else if (intensity < 0.7) {
    intensityValue.textContent = '中等';
  } else {
    intensityValue.textContent = '强烈';
  }

  if (viewer && viewer.splatMesh) {
    viewer.splatMesh.scale.set(currentScale, currentScale, currentScale);
    viewer.splatMesh.updateMatrix();
    viewer.splatMesh.updateMatrixWorld(true);

    // Debounce expensive bounding box recomputation
    clearTimeout(bbTimeout);
    bbTimeout = setTimeout(() => {
      if (viewer.splatMesh && viewer.splatMesh.geometry) {
        viewer.splatMesh.geometry.computeBoundingBox();
        viewer.splatMesh.geometry.computeBoundingSphere();
      }
    }, 200);

    if (viewer.camera) {
      viewer.camera.far = 1000 * currentScale;
      viewer.camera.updateProjectionMatrix();
    }
  }

  updateEdgeHandling();
}

// 边缘处理
function updateEdgeHandling() {
  // 根据 frame 实际尺寸计算裁剪量（约 16% 的短边）
  const frameW = viewerFrame.clientWidth || 500;
  const baseCrop = Math.round(frameW * 0.16);

  if (edgeMode === 'crop') {
    // 动态裁剪：bars 随 scale 变化
    const cropPx = Math.round(baseCrop + 10 / currentScale);
    cropBars.forEach(bar => {
      if (bar.classList.contains('crop-top') || bar.classList.contains('crop-bottom')) {
        bar.style.height = cropPx + 'px';
      } else {
        bar.style.width = cropPx + 'px';
      }
    });
    if (viewer?.camera && baseFOV) {
      viewer.camera.fov = baseFOV;
      viewer.camera.updateProjectionMatrix();
    }
    // 恢复 Z 轴手动控制
    if (savedCamPosZ !== null) {
      camPos.z = savedCamPosZ;
      savedCamPosZ = null;
    }
    camPosZSlider.disabled = false;
    camPosZSlider.style.opacity = '1';
    camPosZSlider.value = camPos.z;
    camPosZValue.textContent = camPos.z.toFixed(2);
    updateCamera();
  } else {
    // FOV 模式：bars 固定比例，Z 轴自动靠近补偿
    cropBars.forEach(bar => {
      if (bar.classList.contains('crop-top') || bar.classList.contains('crop-bottom')) {
        bar.style.height = baseCrop + 'px';
      } else {
        bar.style.width = baseCrop + 'px';
      }
    });
    if (viewer?.camera && baseFOV) {
      viewer.camera.fov = baseFOV;
      viewer.camera.updateProjectionMatrix();
    }
    if (savedCamPosZ === null) savedCamPosZ = camPos.z;
    const frameH = viewerFrame.clientHeight || 667;
    const cropFraction = (baseCrop * 2) / frameH;
    camPos.z = savedCamPosZ - cropFraction / currentScale * 10;
    camPosZSlider.value = camPos.z;
    camPosZValue.textContent = camPos.z.toFixed(2);
    camPosZSlider.disabled = true;
    camPosZSlider.style.opacity = '0.4';
    updateCamera();
  }
}

// 效果强度滑块
intensitySlider.addEventListener('input', (e) => {
  currentIntensity = parseFloat(e.target.value);
  updateIntensity(currentIntensity);
});

// 边缘处理模式切换
edgeToggleBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    edgeToggleBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    edgeMode = btn.dataset.mode;
    updateEdgeHandling();
  });
});

// 2D控制器 (XY) 鼠标交互
xyController.addEventListener('mousedown', (e) => {
  isDragging = true;
  updateXYFromMouse(e);
});

document.addEventListener('mousemove', (e) => {
  if (isDragging) updateXYFromMouse(e);
});

document.addEventListener('mouseup', () => {
  isDragging = false;
});

function updateXYFromMouse(e) {
  const rect = xyController.getBoundingClientRect();
  const normalizedX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const normalizedY = ((e.clientY - rect.top) / rect.height) * 2 - 1;

  camPos.x = Math.max(-xyRange, Math.min(xyRange, normalizedX * xyRange));
  camPos.y = Math.max(-xyRange, Math.min(xyRange, -normalizedY * xyRange));

  // 同步插值位置（避免陀螺仪冲突）
  targetCamPos.x = currentCamPos.x = camPos.x;
  targetCamPos.y = currentCamPos.y = camPos.y;

  // 更新摇杆位置
  xyJoystick.style.left = ((camPos.x / xyRange) + 1) * 50 + '%';
  xyJoystick.style.top = ((-camPos.y / xyRange) + 1) * 50 + '%';

  camPosXValue.textContent = camPos.x.toFixed(2);
  camPosYValue.textContent = camPos.y.toFixed(2);

  updateCamera();
}

// Z轴滑块
camPosZSlider.addEventListener('input', (e) => {
  camPos.z = parseFloat(e.target.value);
  camPosZValue.textContent = camPos.z.toFixed(2);
  updateCamera();
});

// Z轴滚轮控制
canvasContainer.addEventListener('wheel', (e) => {
  e.preventDefault();
  camPos.z += e.deltaY > 0 ? 0.1 : -0.1;
  camPos.z = Math.max(-5, Math.min(5, camPos.z));
  camPosZSlider.value = camPos.z;
  camPosZValue.textContent = camPos.z.toFixed(2);
  updateCamera();
}, { passive: false });

// 重置按钮
resetBtn.addEventListener('click', () => {
  camPos = { x: 0, y: 0, z: 0.5 };
  xyJoystick.style.left = '50%';
  xyJoystick.style.top = '50%';
  camPosXValue.textContent = '0.00';
  camPosYValue.textContent = '0.00';
  camPosZSlider.value = 0.5;
  camPosZValue.textContent = '0.50';
  updateCamera();
  showStatus('已重置所有参数', 'success');
});

// 自动调整按钮
autoAdjustBtn.addEventListener('click', () => {
  adjustCameraToSceneBounds();
  showStatus('已自动调整相机', 'success');
});

// 加载文件按钮
loadFileBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    if (isLoading) {
      showStatus('正在加载中，请稍候', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    if (viewer && viewer.splatMesh) {
      await viewer.removeSplatScene(0);
    }
    await loadSplatScene(url);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('文件加载失败:', err);
    showStatus('文件加载失败: ' + err.message, 'error');
  }
});

// 启动
initViewer();

// ========== 陀螺仪功能 ==========

async function requestGyroPermission() {
  if (typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response === 'granted') return true;
      showStatus('陀螺仪权限被拒绝', 'error');
      return false;
    } catch (error) {
      console.error('请求陀螺仪权限失败:', error);
      showStatus('请求权限失败: ' + error.message, 'error');
      return false;
    }
  }
  return true;
}

function handleOrientation(event) {
  if (!gyroEnabled) return;

  perfStats.gyroEventCount++;

  const beta = event.beta || 0;
  const gamma = event.gamma || 0;
  const deltaBeta = beta - gyroBaseOrientation.beta;
  const deltaGamma = gamma - gyroBaseOrientation.gamma;

  const maxTilt = 30;
  const newX = (deltaGamma / maxTilt) * xyRange * gyroSensitivity;
  const newY = (deltaBeta / maxTilt) * xyRange * gyroSensitivity;

  targetCamPos.x = Math.max(-xyRange, Math.min(xyRange, newX));
  targetCamPos.y = Math.max(-xyRange, Math.min(xyRange, newY));

  startInterpolation();
}

async function enableGyro() {
  const hasPermission = await requestGyroPermission();
  if (!hasPermission) return;

  gyroBaseOrientation = { beta: 0, gamma: 0 };
  window.addEventListener('deviceorientation', handleOrientation);

  // 等待第一次数据设置基准
  window.addEventListener('deviceorientation', (event) => {
    gyroBaseOrientation.beta = event.beta || 0;
    gyroBaseOrientation.gamma = event.gamma || 0;
  }, { once: true });

  gyroEnabled = true;
  gyroToggleBtn.textContent = '禁用陀螺仪';
  gyroToggleBtn.style.background = '#555';
  gyroToggleBtn.style.borderColor = '#555';
  gyroSensitivityGroup.style.display = 'block';
  showStatus('陀螺仪已启用', 'success');

  perfStats.renderCount = 0;
  perfStats.interpFrameCount = 0;
}

function disableGyro() {
  window.removeEventListener('deviceorientation', handleOrientation);
  gyroEnabled = false;

  isInterpolating = false;
  if (interpAnimationId) {
    cancelAnimationFrame(interpAnimationId);
    interpAnimationId = null;
  }

  gyroToggleBtn.textContent = '启用陀螺仪';
  gyroToggleBtn.style.background = '#1a1a1a';
  gyroToggleBtn.style.borderColor = '#1a1a1a';
  gyroSensitivityGroup.style.display = 'none';
  showStatus('陀螺仪已禁用', 'success');
}

gyroToggleBtn.addEventListener('click', () => {
  gyroEnabled ? disableGyro() : enableGyro();
});

gyroSensitivitySlider.addEventListener('input', (e) => {
  gyroSensitivity = parseFloat(e.target.value);
  gyroSensitivityValue.textContent = gyroSensitivity.toFixed(1) + 'x';
});

// ========== 最小化功能 ==========

const controlPanel = document.getElementById('controlPanel');
const minimizeBtn = document.getElementById('minimizeBtn');
const floatingIcon = document.getElementById('floatingIcon');

minimizeBtn.addEventListener('click', () => {
  controlPanel.classList.add('minimized');
  floatingIcon.style.display = 'flex';
});

floatingIcon.addEventListener('click', () => {
  controlPanel.classList.remove('minimized');
  floatingIcon.style.display = 'none';
});
