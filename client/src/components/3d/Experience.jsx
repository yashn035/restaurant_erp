import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { 
    Float, 
    MeshDistortMaterial, 
    MeshWobbleMaterial, 
    PerspectiveCamera,
    OrbitControls,
    Environment,
    ContactShadows,
    Text3D,
    Center
} from '@react-three/drei';
import * as THREE from 'three';

const FloatingShape = ({ position, color, speed, distort, radius }) => {
    const mesh = useRef();
    useFrame((state) => {
        const t = state.clock.getElapsedTime();
        mesh.current.position.y += Math.sin(t * speed) * 0.002;
        mesh.current.rotation.x = Math.cos(t * speed) * 0.2;
        mesh.current.rotation.y = Math.sin(t * speed) * 0.2;
    });

    return (
        <Float speed={speed} rotationIntensity={1.5} floatIntensity={2}>
            <mesh ref={mesh} position={position}>
                <sphereGeometry args={[radius, 64, 64]} />
                <MeshDistortMaterial
                    color={color}
                    speed={speed}
                    distort={distort}
                    radius={1}
                    metalness={0.8}
                    roughness={0.2}
                />
            </mesh>
        </Float>
    );
};

const ServingCloche = () => {
    const mesh = useRef();
    useFrame((state) => {
        const t = state.clock.getElapsedTime();
        mesh.current.rotation.y = t * 0.5;
        mesh.current.position.y = Math.sin(t * 0.5) * 0.2;
    });

    return (
        <group ref={mesh}>
            {/* Cloche Top (Hemisphere) */}
            <mesh position={[0, 0.5, 0]}>
                <sphereGeometry args={[1.5, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial 
                    color="#e2e8f0" 
                    metalness={1} 
                    roughness={0.05} 
                    envMapIntensity={2}
                />
            </mesh>
            {/* Cloche Handle */}
            <mesh position={[0, 2, 0]}>
                <torusGeometry args={[0.15, 0.05, 16, 32]} />
                <meshStandardMaterial color="#f59e0b" metalness={1} roughness={0.1} />
            </mesh>
            {/* Base Plate */}
            <mesh position={[0, 0.4, 0]}>
                <cylinderGeometry args={[1.8, 1.8, 0.1, 64]} />
                <meshStandardMaterial color="#cbd5e1" metalness={1} roughness={0.1} />
            </mesh>
        </group>
    );
};

const FloatingCutlery = ({ position, rotation }) => {
    return (
        <Float speed={3} rotationIntensity={2} floatIntensity={1.5}>
            <group position={position} rotation={rotation}>
                {/* Knife Handle */}
                <mesh position={[0, -0.5, 0]}>
                    <boxGeometry args={[0.1, 1, 0.05]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.5} />
                </mesh>
                {/* Knife Blade */}
                <mesh position={[0, 0.5, 0]}>
                    <boxGeometry args={[0.08, 1.2, 0.02]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={1} roughness={0.1} />
                </mesh>
            </group>
        </Float>
    );
};

const Experience = () => {
    return (
        <div className="w-full h-full min-h-[500px]">
            <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 0, 8], fov: 35 }}>
                <PerspectiveCamera makeDefault position={[0, 0, 8]} fov={35} />
                
                <ambientLight intensity={0.5} />
                <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={1} castShadow />
                <pointLight position={[-10, -10, -10]} intensity={1} color="#f59e0b" />
                <pointLight position={[0, 5, 0]} intensity={0.5} color="#ffffff" />
                
                <Center>
                    <ServingCloche />
                </Center>

                {/* Floating Props */}
                <FloatingCutlery position={[-3.5, 1, -2]} rotation={[0.5, 0.2, 0.5]} />
                <FloatingCutlery position={[3.5, -1, -1]} rotation={[-0.3, -0.5, -0.2]} />
                
                <FloatingShape 
                    position={[4, 2, -4]} 
                    color="#f59e0b" 
                    speed={1} 
                    distort={0.2} 
                    radius={0.3} 
                />
                
                {/* Floating Herbs (Green Shapes) */}
                <FloatingShape 
                    position={[-4, 2, -3]} 
                    color="#10b981" 
                    speed={1.2} 
                    distort={0.5} 
                    radius={0.2} 
                />
                <FloatingShape 
                    position={[2, -3, -2]} 
                    color="#059669" 
                    speed={0.8} 
                    distort={0.6} 
                    radius={0.25} 
                />
                
                <FloatingShape 
                    position={[-4, -1, -3]} 
                    color="#4f46e5" 
                    speed={2} 
                    distort={0.3} 
                    radius={0.5} 
                />

                <ContactShadows 
                    position={[0, -3.5, 0]} 
                    opacity={0.4} 
                    scale={20} 
                    blur={2} 
                    far={4.5} 
                />
                
                <Environment preset="city" />
                
                <OrbitControls 
                    enableZoom={false} 
                    enablePan={false} 
                    autoRotate 
                    autoRotateSpeed={0.5} 
                />
            </Canvas>
        </div>
    );
};

export default Experience;
