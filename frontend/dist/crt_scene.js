import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
function createMarkerWall() {
    const width = 1024;
    const height = 512;
    // 1. Текстура цвета (тёмный бетон + надпись маркером)
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = width;
    colorCanvas.height = height;
    const ctx = colorCanvas.getContext('2d');
    // 2. Текстура шероховатости / рельефа (Bump Map)
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bCtx = bumpCanvas.getContext('2d');
    if (ctx && bCtx) {
        // Базовый тёмный цвет стены
        ctx.fillStyle = '#161716';
        ctx.fillRect(0, 0, width, height);
        // Зернистость штукатурк6
        for (let i = 0; i < 25000; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const shade = 16 + Math.floor(Math.random() * 24);
            ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
            ctx.fillRect(x, y, 2, 2);
        }
        // Надпись «маркером» поверх фактуры
        ctx.save();
        ctx.translate(90, 140);
        ctx.rotate(-0.025); // лёгкий наклон руки
        ctx.font = 'bold 40px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(215, 225, 215, 0.8)';
        ctx.fillText('01 // SYSTEM_PROFILE', 0, 0);
        ctx.font = '24px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(195, 205, 195, 0.72)';
        ctx.fillText('> Adilet Shamzaev — Software Engineer', 0, 55);
        ctx.fillText('> C++ / OpenGL ES / WebAssembly / Linux', 0, 95);
        ctx.fillText('> Low-level web & graphics engines', 0, 135);
        ctx.restore();
        // Генерируем карту высот для bumpMap (чем светлее пиксель, тем выше бугорок)
        bCtx.fillStyle = '#808080';
        bCtx.fillRect(0, 0, width, height);
        for (let i = 0; i < 45000; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const heightVal = Math.floor(Math.random() * 255);
            bCtx.fillStyle = `rgb(${heightVal}, ${heightVal}, ${heightVal})`;
            bCtx.fillRect(x, y, 2, 2);
        }
    }
    const colorTex = new THREE.CanvasTexture(colorCanvas);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    const wallGeo = new THREE.PlaneGeometry(14, 7);
    const wallMat = new THREE.MeshStandardMaterial({
        map: colorTex,
        bumpMap: bumpTex,
        bumpScale: 0.045, // глубина рельефа при боковом освещении
        roughness: 0.88,
        metalness: 0.05,
    });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(0, 0, -2.5); // ставим стену позади телевизора
    return wallMesh;
}
export function initCRTScene() {
    const canvas = document.getElementById('crt-canvas');
    if (!(canvas instanceof HTMLCanvasElement)) {
        console.error('Canvas element not found or is not a canvas.');
        return;
    }
    const scene = new THREE.Scene();
    const fov = 45;
    const aspect = window.innerWidth / window.innerHeight;
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
    camera.position.set(0, 0, 5);
    const renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: true,
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.06);
    scene.add(ambientLight);
    // Добавляем стену с маркером
    const markerWall = createMarkerWall();
    scene.add(markerWall);
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 512;
    screenCanvas.height = 384;
    const screenCtx = screenCanvas.getContext('2d');
    // Прожектор света, бьющий на стену (потом привяжем его прямо к экрану ТВ)
    const tvSpotLight = new THREE.SpotLight(0xeef4ff, 18, 16, Math.PI / 4.5, 0.85, 1.4);
    tvSpotLight.position.set(-1.6, -0.4, 1.2);
    tvSpotLight.target.position.set(0.4, 0, -2.5);
    scene.add(tvSpotLight);
    scene.add(tvSpotLight.target);
    // Получаем ссылки на существующие фоновые канвасы
    const textCanvas = document.getElementById('text-canvas');
    const bgCanvas = document.getElementById('bg-canvas');
    // Создаём текстуру Three.js из нашего склеенного канваса
    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.flipY = false;
    const loader = new GLTFLoader();
    loader.load('./assets/crt_tv.glb', (gltf) => {
        const tv_model = gltf.scene;
        scene.add(tv_model);
        tv_model.rotation.y = -Math.PI / 2 + 0.45; // Rotate the model to face the camera
        tv_model.scale.setScalar(2);
        tv_model.position.set(-1.8, -0.6, 0.8);
        tv_model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                console.log('Mesh found:', child.name);
                if (child.name === 'Screen') {
                    child.material = new THREE.MeshBasicMaterial({ map: screenTexture });
                }
            }
        });
    }, undefined, (error) => {
        console.error('Error loading CRT TV model:', error);
    });
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
    const targetLook = { x: 0, y: 0 };
    const currentLook = { x: 0, y: 0 };
    window.addEventListener('mousemove', (e) => {
        targetLook.x = (e.clientX / window.innerWidth) * 2 - 1;
        targetLook.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });
    window.addEventListener('deviceorientation', (e) => {
        if (e.gamma !== null && e.beta !== null) {
            targetLook.x = THREE.MathUtils.clamp(e.gamma / 30, -1, 1);
            targetLook.y = THREE.MathUtils.clamp((e.beta - 45) / 30, -1, 1);
        }
    });
    function animate() {
        requestAnimationFrame(animate);
        if (screenCtx && textCanvas && bgCanvas) {
            screenCtx.fillStyle = '#0a0a0a';
            screenCtx.fillRect(0, 0, screenCanvas.width, screenCanvas.height);
            screenCtx.drawImage(textCanvas, 0, 0, screenCanvas.width, screenCanvas.height);
            screenCtx.drawImage(bgCanvas, 0, 0, screenCanvas.width, screenCanvas.height);
            screenTexture.needsUpdate = true;
        }
        // Плавное приближение к целевому положению взгляда
        currentLook.x += (targetLook.x - currentLook.x) * 0.06;
        currentLook.y += (targetLook.y - currentLook.y) * 0.06;
        // Ограничиваем вращение камеры по вертикали
        const maxVerticalAngle = Math.PI / 6; // 30 градусов
        const verticalAngle = THREE.MathUtils.clamp(currentLook.y * maxVerticalAngle, -maxVerticalAngle, maxVerticalAngle);
        camera.position.x = currentLook.x * 0.35;
        camera.position.y = currentLook.y * 0.2;
        camera.lookAt(0, 0, -1);
        renderer.render(scene, camera);
    }
    ;
    animate();
}
//# sourceMappingURL=crt_scene.js.map