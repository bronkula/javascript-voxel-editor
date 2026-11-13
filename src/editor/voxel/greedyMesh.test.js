import { describe, expect, test } from "vitest";
import { buildGreedyMesh } from "./greedyMesh.js";

function quadCount(mesh) {
    return mesh.indices.length / 6;
}

function faceNormals(mesh) {
    const result = [];
    for (let i = 0; i < mesh.indices.length; i += 3) {
        const [a, b, c] = [
            mesh.indices[i],
            mesh.indices[i + 1],
            mesh.indices[i + 2],
        ].map((index) => [
            mesh.positions[index * 3],
            mesh.positions[index * 3 + 1],
            mesh.positions[index * 3 + 2],
        ]);
        const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const cross = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0],
        ];
        const n = mesh.indices[i] * 3;
        result.push({
            geometric: cross,
            stored: [mesh.normals[n], mesh.normals[n + 1], mesh.normals[n + 2]],
        });
    }
    return result;
}

describe("buildGreedyMesh", () => {
    test("single cell produces six quads", () => {
        const mesh = buildGreedyMesh([{ x: 0, y: 0, z: 0 }]);
        expect(quadCount(mesh)).toBe(6);
    });

    test("a solid box is drawn as six quads regardless of size", () => {
        const cells = [];
        for (let x = 0; x < 4; x += 1) {
            for (let y = 0; y < 3; y += 1) {
                for (let z = 0; z < 5; z += 1) {
                    cells.push({ x, y, z });
                }
            }
        }

        const mesh = buildGreedyMesh(cells);
        expect(quadCount(mesh)).toBe(6);

        let minX = Infinity;
        let maxX = -Infinity;
        for (let i = 0; i < mesh.positions.length; i += 3) {
            minX = Math.min(minX, mesh.positions[i]);
            maxX = Math.max(maxX, mesh.positions[i]);
        }
        expect(minX).toBe(0);
        expect(maxX).toBe(4);
    });

    test("shared faces between adjacent cells are not emitted", () => {
        const mesh = buildGreedyMesh([
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 0, z: 0 },
        ]);
        expect(quadCount(mesh)).toBe(6);
    });

    test("L-shaped wall merges into minimal quads", () => {
        const mesh = buildGreedyMesh([
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 0, z: 0 },
            { x: 0, y: 1, z: 0 },
        ]);
        // Front/back faces need 2 quads each; 6 side faces cover the perimeter.
        expect(quadCount(mesh)).toBe(10);
    });

    test("triangle winding matches the outward normal", () => {
        const mesh = buildGreedyMesh([
            { x: 0, y: 0, z: 0 },
            { x: 2, y: -1, z: 3 },
        ]);
        for (const { geometric, stored } of faceNormals(mesh)) {
            const dot =
                geometric[0] * stored[0] +
                geometric[1] * stored[1] +
                geometric[2] * stored[2];
            expect(dot).toBeGreaterThan(0);
        }
    });

    test("empty input yields empty buffers", () => {
        const mesh = buildGreedyMesh([]);
        expect(mesh.positions.length).toBe(0);
        expect(mesh.indices.length).toBe(0);
    });
});
