/** Separate production-bundled print component; NEVER imported into the app page. */
import { leesTekenobjecten } from "/home/runner/work/open-office-studio/open-office-studio/application/src/rekenblad/tekenobjecten.ts";
import { tekenObjectenOpCanvas } from "/home/runner/work/open-office-studio/open-office-studio/application/src/rekenblad/tekenobjectCanvas.ts";
import sourceUrl from "/home/runner/work/open-office-studio/open-office-studio/application/qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx?url";
window.__chord380Print = { status: "running" };
try {
  const response = await fetch(sourceUrl);
  if (!response.ok) throw Error("Missing bundled component fixture");
  const source = new Uint8Array(await response.arrayBuffer());
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", source))].map(n => n.toString(16).padStart(2,"0")).join("");
  if (digest !== "7b3410fa3b5cb0897bf6a4caf61390e65199aa5e9f5c1f95f3025c49932c1196") throw Error("Component fixture changed");
  const run = async sourceBytes => {
          const original = leesTekenobjecten(Uint8Array.from(sourceBytes)).find(
            (o) => o.vorm === "chord",
          );
          const cases = [
            {
              name: "source-major",
              w: 200,
              h: 100,
              rotation: 0,
              x: false,
              y: false,
              begin: 7798761,
              einde: 347606,
            },
            {
              name: "minor-flip",
              w: 100,
              h: 200,
              rotation: 30,
              x: true,
              y: false,
              begin: 0,
              einde: 5400000,
            },
            {
              name: "major-rotated",
              w: 200,
              h: 100,
              rotation: 270,
              x: false,
              y: true,
              begin: 2700000,
              einde: 16200000,
            },
            {
              name: "full-turn",
              w: 200,
              h: 100,
              rotation: 0,
              x: false,
              y: false,
              begin: 0,
              einde: 0,
            },
          ];
          const result = [];
          for (const v of cases) {
            const canvas = document.createElement("canvas");
            canvas.width = 400;
            canvas.height = 400;
            const c = canvas.getContext("2d");
            const o = {
              ...original,
              plek: { row: 0, col: 0, x: 80, y: 80, breedte: v.w, hoogte: v.h },
              einde: undefined,
              rotatie: v.rotation,
              spiegelX: v.x,
              spiegelY: v.y,
              chord: { begin: v.begin, einde: v.einde },
            };
            await tekenObjectenOpCanvas(
              c,
              { cellPosition: () => ({ x: 0, y: 0 }) },
              [o],
              { rij1: 0, kol1: 0 },
              400,
              400,
              0,
              0,
              1,
            );
            const image = c.getImageData(0, 0, 400, 400),
              rx = v.w / 2,
              ry = v.h / 2;
            const ray = (a) => {
              const t = (a * Math.PI) / 10800000,
                r = (rx * ry) / Math.hypot(ry * Math.cos(t), rx * Math.sin(t));
              return { x: rx + r * Math.cos(t), y: ry + r * Math.sin(t) };
            };
            const s = ray(v.begin),
              e = ray(v.einde),
              dx = e.x - s.x,
              dy = e.y - s.y,
              len = Math.hypot(dx, dy),
              angle = (v.rotation * Math.PI) / 180,
              cos = Math.cos(angle),
              sin = Math.sin(angle);
            let checked = 0,
              inside = 0;
            const mismatches = [];
            // A quarter ellipse has a small chord segment. Sample every2px,
            // keeping the original minimum interior coverage and zero mismatches.
            for (let y = 1; y < 400; y += 2)
              for (let x = 1; x < 400; x += 2) {
                const xx = x + 0.5 - (80 + rx),
                  yy = y + 0.5 - (80 + ry);
                let px = cos * xx + sin * yy,
                  py = -sin * xx + cos * yy;
                if (v.x) px = -px;
                if (v.y) py = -py;
                px += rx;
                py += ry;
                const ellipse = ((px - rx) / rx) ** 2 + ((py - ry) / ry) ** 2,
                  cross = dx * (py - s.y) - dy * (px - s.x);
                if (
                  Math.abs(ellipse - 1) < 0.06 ||
                  (len > 1e-8 && Math.abs(cross) / len < 2)
                )
                  continue;
                const filled =
                    ellipse < 1 && (v.begin === v.einde || cross < 0),
                  i = (y * 400 + x) * 4;
                const actual =
                  image.data[i + 3] > 200 &&
                  image.data[i] === 153 &&
                  image.data[i + 1] === 204 &&
                  image.data[i + 2] === 255;
                checked++;
                if (filled) inside++;
                if (actual !== filled && mismatches.length < 12)
                  mismatches.push({
                    x,
                    y,
                    filled,
                    pixel: [...image.data.slice(i, i + 4)],
                  });
              }
            result.push({
              case: v.name,
              checked,
              inside,
              mismatches,
              png: canvas.toDataURL("image/png"),
            });
          }
          return result;
  };
  window.__chord380Print = { status: "collected-not-native-or-app-print-acceptance", fixtureSha256: digest, cases: await run(source) };
} catch (e) { window.__chord380Print = { status: "failed", error: String(e.stack || e) }; }
