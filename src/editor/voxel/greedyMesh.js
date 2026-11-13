/**
 * Builds a surface mesh for unit voxel cells, skipping faces shared between
 * cells and merging coplanar exposed faces into larger quads.
 * A cell {x, y, z} occupies [x, x+1] x [y, y+1] x [z, z+1].
 */
export function buildGreedyMesh(cells) {
    const occupied = new Set();
    for (const cell of cells) {
        occupied.add(cellKey(cell.x, cell.y, cell.z));
    }

    const positions = [];
    const normals = [];
    const indices = [];

    for (let axis = 0; axis < 3; axis += 1) {
        const uAxis = (axis + 1) % 3;
        const vAxis = (axis + 2) % 3;

        for (const sign of [1, -1]) {
            const facesByPlane = new Map();

            for (const cell of cells) {
                const coords = [cell.x, cell.y, cell.z];
                const neighbor = [...coords];
                neighbor[axis] += sign;
                if (
                    occupied.has(cellKey(neighbor[0], neighbor[1], neighbor[2]))
                ) {
                    continue;
                }

                const plane = sign > 0 ? coords[axis] + 1 : coords[axis];
                let faces = facesByPlane.get(plane);
                if (!faces) {
                    faces = new Map();
                    facesByPlane.set(plane, faces);
                }
                faces.set(faceKey(coords[uAxis], coords[vAxis]), [
                    coords[uAxis],
                    coords[vAxis],
                ]);
            }

            for (const [plane, faces] of facesByPlane) {
                for (const quad of mergeFaces(faces)) {
                    emitQuad(
                        { positions, normals, indices },
                        { axis, uAxis, vAxis, sign, plane, ...quad },
                    );
                }
            }
        }
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        indices:
            positions.length / 3 > 65535
                ? new Uint32Array(indices)
                : new Uint16Array(indices),
    };
}

function mergeFaces(faces) {
    const ordered = [...faces.values()].sort(
        (a, b) => a[1] - b[1] || a[0] - b[0],
    );
    const used = new Set();
    const quads = [];

    for (const [u, v] of ordered) {
        if (used.has(faceKey(u, v))) {
            continue;
        }

        let width = 1;
        while (isFree(faces, used, u + width, v)) {
            width += 1;
        }

        let height = 1;
        while (isRowFree(faces, used, u, v + height, width)) {
            height += 1;
        }

        for (let dv = 0; dv < height; dv += 1) {
            for (let du = 0; du < width; du += 1) {
                used.add(faceKey(u + du, v + dv));
            }
        }

        quads.push({ u, v, width, height });
    }

    return quads;
}

function isFree(faces, used, u, v) {
    const key = faceKey(u, v);
    return faces.has(key) && !used.has(key);
}

function isRowFree(faces, used, u, v, width) {
    for (let du = 0; du < width; du += 1) {
        if (!isFree(faces, used, u + du, v)) {
            return false;
        }
    }
    return true;
}

function emitQuad(
    out,
    { axis, uAxis, vAxis, sign, plane, u, v, width, height },
) {
    const base = out.positions.length / 3;
    const corners = [
        [u, v],
        [u + width, v],
        [u + width, v + height],
        [u, v + height],
    ];

    for (const [cu, cv] of corners) {
        const point = [0, 0, 0];
        point[axis] = plane;
        point[uAxis] = cu;
        point[vAxis] = cv;
        out.positions.push(point[0], point[1], point[2]);

        const normal = [0, 0, 0];
        normal[axis] = sign;
        out.normals.push(normal[0], normal[1], normal[2]);
    }

    // u x v points along +axis, so flip winding for faces pointing along -axis.
    if (sign > 0) {
        out.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
        out.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
}

function cellKey(x, y, z) {
    return `${x},${y},${z}`;
}

function faceKey(u, v) {
    return `${u},${v}`;
}
