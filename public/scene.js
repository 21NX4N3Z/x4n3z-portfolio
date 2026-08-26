/* scene.js — interactive 3D lattice background (three.js via CDN)
   drag empty space = orbit · click core = pulse · konami = overdrive */
(function () {
  "use strict";
  var canvas = document.getElementById("bg");
  if (!canvas) return;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  import("https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js")
    .then(init)
    .catch(function () {
      /* CDN blocked -> page still fully usable without the toy */
    });

  function init(THREE) {
    var CYAN = 0x22d3ee, GREEN = 0x34d399, GRIDCOL = 0x14333e;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050a0f, 0.055);

    var cam = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    cam.position.set(0, 3.4, 9.5);

    /* ---- wave lattice floor ---- */
    var segs = 46;
    var gridGeo = new THREE.PlaneGeometry(64, 64, segs, segs);
    var gridMat = new THREE.MeshBasicMaterial({
      color: GRIDCOL, wireframe: true, transparent: true, opacity: 0.6
    });
    var grid = new THREE.Mesh(gridGeo, gridMat);
    grid.rotation.x = -Math.PI / 2;
    scene.add(grid);
    var basePos = gridGeo.attributes.position.array.slice();

    /* ---- clickable core ---- */
    var coreMat = new THREE.MeshBasicMaterial({
      color: CYAN, wireframe: true, transparent: true, opacity: 0.9
    });
    var core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), coreMat);
    core.position.set(0, 3.0, -2);
    scene.add(core);

    var heartMat = new THREE.MeshBasicMaterial({
      color: GREEN, wireframe: true, transparent: true, opacity: 0.55
    });
    var heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), heartMat);
    core.add(heart);

    /* ---- drifting particles ---- */
    var N = 800;
    var pGeo = new THREE.BufferGeometry();
    var pArr = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 46;
      pArr[i * 3 + 1] = Math.random() * 14 + 0.5;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 46;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
    var pMat = new THREE.PointsMaterial({
      color: CYAN, size: 0.055, transparent: true, opacity: 0.65
    });
    var dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    /* ---- orbit state ---- */
    var curRY = 0, curRX = 0.12, tgtRY = 0, tgtRX = 0.12;
    var velY = 0, dragging = false, moved = 0, lx = 0, ly = 0, downT = 0;
    var pulse = 0, overdrive = 0, speed = 1;

    var INTERACTIVE = "a,button,input,select,textarea,label,dialog,summary,[role=button]";

    function onDown(e) {
      if (e.target.closest && e.target.closest(INTERACTIVE)) return;
      dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; downT = Date.now();
    }
    function onMove(e) {
      if (!dragging) return;
      var dx = e.clientX - lx, dy = e.clientY - ly;
      moved += Math.abs(dx) + Math.abs(dy);
      lx = e.clientX; ly = e.clientY;
      tgtRY += dx * 0.0045; tgtRX += dy * 0.003;
      tgtRX = Math.max(-0.25, Math.min(0.75, tgtRX));
      velY = dx * 0.00045;
    }
    function onUp(e) {
      if (!dragging) return;
      dragging = false;
      if (moved < 6 && Date.now() - downT < 350) tapCheck(e);
    }
    function tapCheck(e) {
      var ndc = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      var ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, cam);
      if (ray.intersectObject(core, true).length) {
        pulse = 1; velY += 0.02;
        document.dispatchEvent(new CustomEvent("core-hit"));
      } else {
        pulse = Math.max(pulse, 0.45);
        document.dispatchEvent(new CustomEvent("lattice-tap"));
      }
    }
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", function () { dragging = false; });

    /* overdrive trigger from page script (konami) */
    document.addEventListener("overdrive", function () {
      overdrive = 6; pulse = 1; velY += 0.05;
    });

    function resize() {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
    }
    window.addEventListener("resize", resize);
    resize();

    var t = 0;
    function wave(time) {
      var pos = gridGeo.attributes.position;
      for (var i = 0; i < pos.count; i++) {
        var x = basePos[i * 3], y = basePos[i * 3 + 1];
        pos.array[i * 3 + 2] =
          Math.sin(x * 0.28 + time * 0.9) * 0.42 +
          Math.cos(y * 0.22 + time * 0.6) * 0.30;
      }
      pos.needsUpdate = true;
    }

    function render(time) {
      var od = overdrive > 0 ? 6 : 1;
      speed = (dragging ? 1 : 1) * (reduced ? 0 : 1);
      if (!reduced) t = time * 0.001;
      wave(t);

      curRY += (tgtRY - curRY) * 0.08 + velY * (reduced ? 0 : 1);
      curRX += (tgtRX - curRX) * 0.08;
      velY *= 0.94;

      if (!reduced || dragging) {
        var R = 9.5;
        cam.position.x = Math.sin(curRY) * R;
        cam.position.z = Math.cos(curRY) * R;
        cam.position.y = 3.4 + curRX * 6;
        cam.lookAt(0, 2.4, 0);
      }

      if (!reduced) {
        core.rotation.y = t * 0.35 * od + pulse * 2.2;
        core.rotation.x = Math.sin(t * 0.5) * 0.22;
        heart.rotation.y = -t * 0.9;
        heart.rotation.z = t * 0.6;
        dust.rotation.y = t * 0.014 * od;
        pulse *= 0.93;
        if (overdrive > 0) overdrive -= 1 / 60;
        var hot = overdrive > 0;
        var s = 1 + pulse * 0.4;
        core.scale.set(s, s, s);
        coreMat.opacity = hot ? 1 : 0.62 + pulse * 0.38;
        coreMat.color.setHex(hot ? GREEN : CYAN);
        heartMat.color.setHex(hot ? CYAN : GREEN);
        pMat.size = 0.055 + pulse * 0.05;
        pMat.opacity = 0.65 + pulse * 0.3;
      } else {
        core.rotation.y = 0.6;
        core.scale.set(1, 1, 1);
      }
      renderer.render(scene, cam);
    }

    if (reduced) {
      render(0); /* single static frame; re-render on drag only */
      var rmo = null;
      window.addEventListener("pointermove", function () {
        if (dragging && !rmo) {
          rmo = requestAnimationFrame(function () { render(0); rmo = null; });
        }
      });
      window.addEventListener("pointerup", function () { setTimeout(function(){ render(0); }, 40); });
    } else {
      renderer.setAnimationLoop(render);
    }
  }
})();
