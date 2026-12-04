import {
  BufferGeometry, Color, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, Scene, Vector3,
  WebGLRenderer,
} from "three";
import type { PageDirection, ReadingPage } from "./book";
import { createPageSurface, type PageAction } from "./xr-page";

export function createImmersiveReader(bookTitle: string, turnPage: (direction: PageDirection) => void) {
  const scene = new Scene();
  scene.background = new Color("#101a30");
  const camera = new PerspectiveCamera(60, 1, 0.05, 20);
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.xr.enabled = true;
  // A seated or standing reader gets the same starting book position.
  renderer.xr.setReferenceSpaceType("local");

  const surface = createPageSurface(bookTitle);
  const panel = new Group();
  panel.visible = false;
  const paper = new Mesh(new PlaneGeometry(1.16, 1.16), new MeshBasicMaterial({ map: surface.texture }));
  const backing = new Mesh(new PlaneGeometry(1.175, 1.175), new MeshBasicMaterial({ color: "#586f90" }));
  backing.position.z = -0.006;
  panel.add(backing, paper);
  scene.add(panel);

  const heading = new Vector3();
  const orientation = new Quaternion();
  const raycaster = new Raycaster();
  let currentPage: ReadingPage;
  let hovered: PageAction | undefined;

  function placePanel(pose: XRViewerPose) {
    const { position, orientation: rotation } = pose.transform;
    orientation.set(rotation.x, rotation.y, rotation.z, rotation.w);
    heading.set(0, 0, -1).applyQuaternion(orientation);
    heading.y = 0;
    if (heading.lengthSq() < 0.001) heading.set(0, 0, -1);
    heading.normalize();

    panel.position.set(position.x, position.y - 0.08, position.z).addScaledVector(heading, 1.65);
    panel.rotation.y = Math.atan2(-heading.x, -heading.z);
    panel.visible = true;
    panel.updateMatrixWorld(true);
  }

  function pointAtPage(pose: XRPose) {
    const { position, orientation: rotation } = pose.transform;
    raycaster.ray.origin.set(position.x, position.y, position.z);
    orientation.set(rotation.x, rotation.y, rotation.z, rotation.w);
    raycaster.ray.direction.set(0, 0, -1).applyQuaternion(orientation);
    const [hit] = raycaster.intersectObject(paper, false);
    if (!hit?.uv) return;
    return { distance: hit.distance, action: surface.findAction(hit.uv.x, hit.uv.y, currentPage) };
  }

  function getGazePose(frame: XRFrame, space: XRReferenceSpace) {
    // A browser can expose a head-directed gaze source without granting eye tracking.
    if (frame.session.enabledFeatures?.includes("gaze-tracking") === false) return;
    for (const input of frame.session.inputSources) {
      if (input.targetRayMode === "gaze") return frame.getPose(input.targetRaySpace, space);
    }
  }

  const rayGeometry = new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -1)]);
  const idleRay = new LineBasicMaterial({ color: "#b7cde9" });
  const activeRay = new LineBasicMaterial({ color: "#f5bd79" });
  const rays: Line<BufferGeometry, LineBasicMaterial>[] = [];

  function drawPointerRays(frame: XRFrame, space: XRReferenceSpace) {
    let nextHover: PageAction | undefined;
    let rayIndex = 0;
    for (const input of frame.session.inputSources) {
      if (input.targetRayMode !== "tracked-pointer") continue;
      const pose = frame.getPose(input.targetRaySpace, space);
      if (!pose) continue;

      let ray = rays[rayIndex++];
      if (!ray) {
        ray = new Line(rayGeometry, idleRay);
        rays.push(ray);
        scene.add(ray);
      }
      const { position, orientation: rotation } = pose.transform;
      const hit = pointAtPage(pose);
      ray.position.set(position.x, position.y, position.z);
      ray.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      ray.scale.z = hit?.distance ?? 3;
      ray.material = hit?.action ? activeRay : idleRay;
      ray.visible = true;
      nextHover ??= hit?.action;
    }
    return nextHover;
  }

  function selectPage(event: XRInputSourceEvent) {
    const space = renderer.xr.getReferenceSpace();
    if (!panel.visible || !space) return;
    const { frame, inputSource } = event;
    const pose = getGazePose(frame, space) ?? frame.getPose(inputSource.targetRaySpace, space);
    if (!pose) return;

    const action = pointAtPage(pose)?.action;
    if (action === "previous") turnPage(-1);
    if (action === "next") turnPage(1);
    if (action === "exit") {
      void frame.session.end().catch((error) => {
        console.warn("Could not end the WebXR session", error);
      });
    }
  }

  function drawFrame(_time: number, frame?: XRFrame) {
    const space = renderer.xr.getReferenceSpace();
    if (!frame || !space) return;
    if (!panel.visible) {
      const pose = frame.getViewerPose(space);
      if (!pose) return;
      placePanel(pose);
    }

    for (const ray of rays) ray.visible = false;
    const gaze = getGazePose(frame, space);
    const nextHover = gaze ? pointAtPage(gaze)?.action : drawPointerRays(frame, space);
    if (hovered !== nextHover) {
      hovered = nextHover;
      surface.draw(currentPage, hovered);
    }
    renderer.render(scene, camera);
  }

  renderer.xr.addEventListener("sessionend", () => renderer.setAnimationLoop(null));

  return {
    async start(session: XRSession) {
      panel.visible = false;
      renderer.setAnimationLoop(drawFrame);
      try {
        await renderer.xr.setSession(session);
        session.addEventListener("select", selectPage);
        session.addEventListener("end", () => session.removeEventListener("select", selectPage), { once: true });
      } catch (error) {
        renderer.setAnimationLoop(null);
        throw error;
      }
    },
    renderPage(page: ReadingPage) {
      currentPage = page;
      hovered = undefined;
      surface.draw(currentPage);
    },
  };
}

export type ImmersiveReader = ReturnType<typeof createImmersiveReader>;
