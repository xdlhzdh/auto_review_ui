'use client'

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

// Moved styles to a separate CSS file
import './PromoAnimationPage.css';


export default function PromoAnimationPage() {
    // 使用 useRef 来获取 DOM 元素的引用
    const containerRef = useRef<HTMLDivElement | null>(null);

    // useEffect Hook 用于在组件挂载后执行 side effect
    useEffect(() => {
        // 确保 ref 已经指向了 DOM 元素
        if (!containerRef.current) return;

        // --- Three.js 场景设置 ---
        // 设置场景、相机和渲染器
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.15, 2000);
        camera.position.z = 15; // 调整视距以获得更好的视野
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setClearColor(0x000000, 0); // 透明背景
        containerRef.current.appendChild(renderer.domElement);

        // 创建并添加一个点光源
        const pointLight = new THREE.PointLight(0xffffff, 1);
        pointLight.position.set(0, 0, 10);
        scene.add(pointLight);

        // 创建一个环境光
        const ambientLight = new THREE.AmbientLight(0x404040); // 柔和的白光
        scene.add(ambientLight);

        // 创建一组粒子
        interface Particle extends THREE.Mesh {
            userData: {
                velocity: THREE.Vector3;
            };
        }

        const particles: Particle[] = [];
        const particleCount = 300;
        const geometry = new THREE.SphereGeometry(0.15, 32, 32); // 缩小球体半径并保持高细分段数
        const material = new THREE.MeshStandardMaterial({ color: 0x8a2be2, emissive: 0x8a2be2, emissiveIntensity: 0.5 }); // 紫色发光材质

        for (let i = 0; i < particleCount; i++) {
            // Cast to 'unknown' first to satisfy TypeScript, then to 'Particle'
            const particle = new THREE.Mesh(geometry, material) as unknown as Particle;
            // 随机位置，形成一个球体
            particle.position.set(
                (Math.random() - 0.5) * 20,
                (Math.random() - 0.5) * 20,
                (Math.random() - 0.5) * 20
            );
            particle.userData.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.05,
                (Math.random() - 0.5) * 0.05,
                (Math.random() - 0.5) * 0.05
            );
            particles.push(particle);
            scene.add(particle);
        }

        // 动画循环
        let animationFrameId: number;
        const animate = function () {
            animationFrameId = requestAnimationFrame(animate);

            // 更新粒子位置和动画
            particles.forEach(p => {
                p.position.add(p.userData.velocity);
                // 如果粒子超出边界，重新设置其位置
                if (p.position.length() > 15) {
                    p.position.set(
                        (Math.random() - 0.5) * 20,
                        (Math.random() - 0.5) * 20,
                        (Math.random() - 0.5) * 20
                    );
                    // 重新赋予随机速度
                    p.userData.velocity.set(
                        (Math.random() - 0.5) * 0.05,
                        (Math.random() - 0.5) * 0.05,
                        (Math.random() - 0.5) * 0.05
                    );
                }
            });

            // 旋转场景中的物体
            scene.rotation.x += 0.0005;
            scene.rotation.y += 0.001;

            renderer.render(scene, camera);
        };

        animate();

        // 窗口大小调整
        const onWindowResize = () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        };
        window.addEventListener('resize', onWindowResize, false);

        // --- useEffect cleanup function ---
        // 在组件卸载时执行清理操作，防止内存泄漏
        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', onWindowResize);
            if (containerRef.current) {
                containerRef.current.removeChild(renderer.domElement);
            }
            renderer.dispose();
        };
    }, []); // 空数组表示这个 Hook 只在组件挂载和卸载时运行一次

    return (
        <>
            <div ref={containerRef} id="scene-container"></div>
            <div id="text-overlay">
                <div id="text-content">
                    <h1>Tired of Copilot Review?</h1>
                    <p>We&apos;ve got you covered! Our website automates code reviews and uploads results directly to Confluence.</p>
                    <a href="/" className="cta-button">Experience Now</a>
                </div>
            </div>
        </>
    );
}