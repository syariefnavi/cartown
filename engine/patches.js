/**
 * Car Town HD engine patches.
 *
 * The game loads /games/car_town/car_town_engine_bundle.hd.js, which server/engine.js builds in
 * memory from the untouched assets/engine/car_town_engine_bundle.js by applying the PATCHES
 * below (exact string replace, every occurrence).
 *
 * Adding a patch:
 *   1. Find the exact text in the RAW bundle (not the deobfuscated copy):
 *        node tools/find.js 'snippet'   -> shows raw + readable context
 *   2. Add { id, why, from, to } below. `from` must be raw-bundle text; keep it short but unique.
 *   3. Check: npm run check          -> every patch applies, engine builds
 *      (the server reloads this file automatically; no pm2 restart needed)
 *
 * Rules: never edit the original bundle; a patch that breaks syntax makes the server fall back
 * to the unpatched engine (and the check fails), so the game never goes grey.
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

// Rim pictures the bundle's rims add-on rebuilds (recoveredRimGraphics) although assets/ now serves the real converted
// art (library.json without the "sintetica" mark). Used by the patch 'real-rims-over-recovered'.
function realRimNames() {
  try {
    const { ASSETS } = require('../server/config');
    const bundle = fs.readFileSync(path.join(ASSETS, 'engine', 'car_town_engine_bundle.js'), 'utf8');
    const key = 'const recoveredRimGraphics = ';
    const start = bundle.indexOf(key);
    if (start < 0) return [];
    const a = start + key.length;
    const entries = JSON.parse(bundle.slice(a, bundle.indexOf('};', a) + 1)).entries;
    const wheels = path.join(ASSETS, 'swflib', 'cdn', 'data', '6', 'wheels');
    return Object.keys(entries).filter(n => /^\d+_[ia]_a$/.test(n)).filter(n => {
      const f = path.join(wheels, n + '.swf', 'library.json');
      return fs.existsSync(f) && !fs.readFileSync(f, 'utf8').includes('"sintetica"');
    }).sort();
  } catch (e) {
    return [];
  }
}
const REAL_RIMS = realRimNames();

const PATCHES = [
  {
    id: 'platform-host-wkwk',
    why: 'Standalone build: the engine ships fbgamesweb\'s own neighbour panel (search by name, requests, invite links, gifts, photos) and starts polling its APIs from installNeighborsPanel. Friends come from wkwk.fun now, so when the page provides __ctPlatformHost the panel is not installed and the page routes the "cartown:host" events (invite, ask for gifts, wall posts) to wkwk.fun.',
    from: 'function WIa(){',
    to: 'function WIa(){if(globalThis.__ctPlatformHost){globalThis.__ctPlatformHost();return}',
  },
  {
    id: 'profile-photos-wkwk',
    why: 'Player photos (friends bar, customers, garage labels, races) were https://graph.facebook.com/<id>/picture, built from FacebookURLDefaults.GRAPH_URL in FacebookGraphAPIPlatformUser.picSquare and AbstractFacebook.getImageUrl. Point it at this server: /api/social/graph/<id>/picture serves the player\'s wkwk.fun avatar (server/social.js).',
    from: 'Zp.GRAPH_URL=_0x005216[22257]',
    to: 'Zp.GRAPH_URL="/api/social/graph"',
  },
  {
    id: 'shape-cache-4096',
    why: 'Vector-shape raster cache was capped at 2048 px; zoomed-in / 2x art came out blurry.',
    from: 'BBa=2048',
    to: 'BBa=4096',
  },
  {
    id: 'servertime-fallback',
    why: 'StaticData.serverTime is injected late; an XP gain at login threw on serverNow and skipped level-ups.',
    from: 'this.serverTime.serverNow.time<=PriusHelper.PRII_ANNOUNCE_TIME',
    to: '(this.serverTime||ServerTime.getInstance()).serverNow.time<=PriusHelper.PRII_ANNOUNCE_TIME',
  },
  {
    id: 'ui-scale-noscale',
    why: 'Widescreen: in noScale mode draw the stage at globalThis.CT_UI_SCALE (700 units fill the height).',
    from: 'case Ti.NO_SCALE:break;',
    to: 'case Ti.NO_SCALE:p=h=+globalThis.CT_UI_SCALE||1;break;',
  },
  {
    id: 'ui-scale-viewport-w',
    why: 'Report stage width in stage units under CT_UI_SCALE.',
    from: 'get viewportWidth(){return i.layout.cssWidth}',
    to: 'get viewportWidth(){return i.layout.cssWidth/(i.stage&&i.stage.scaleMode==="noScale"&&i.layout.scaleX||1)}',
  },
  {
    id: 'ui-scale-viewport-h',
    why: 'Report stage height in stage units under CT_UI_SCALE.',
    from: 'get viewportHeight(){return i.layout.cssHeight}',
    to: 'get viewportHeight(){return i.layout.cssHeight/(i.stage&&i.stage.scaleMode==="noScale"&&i.layout.scaleY||1)}',
  },
  {
    id: 'zoom-pivot-box-centre',
    why: 'GameBase zoom pivots on its own 760 box centre (the page centres that box), not stage (380,233).',
    from: 'this._gameSpace.globalToLocal(new x(Ci.STAGE_WIDTH/2,Ci.PLAY_HEIGHT/2))',
    to: 'this._gameSpace.globalToLocal(this.localToGlobal(new x(Ci.STAGE_WIDTH/2,Ci.PLAY_HEIGHT/2)))',
  },
  {
    id: 'zoom-clamp-view-width',
    why: 'Zoom-out clamp keeps the visible width (CT_VIEW_W) inside the town floor; centres a narrower town.',
    from: 'h<1&&(a=globalThis.__cn(this._gameSpace.floor.getBGRect(this._gameSpace).left*h+Ci.STAGE_WIDTH/2/c),u.x<a?u.x=a:(s=this._gameSpace.floor.getBGRect(this._gameSpace).right*h-Ci.STAGE_WIDTH/2/c,u.x>s&&(u.x=s)),',
    to: 'h<1&&(a=globalThis.__cn(this._gameSpace.floor.getBGRect(this._gameSpace).left*h+(globalThis.CT_VIEW_W||Ci.STAGE_WIDTH)/2/c),s=this._gameSpace.floor.getBGRect(this._gameSpace).right*h-(globalThis.CT_VIEW_W||Ci.STAGE_WIDTH)/2/c,a>s?u.x=(a+s)/2:u.x<a?u.x=a:u.x>s&&(u.x=s),',
  },
  {
    id: 'map-drag-view-width',
    why: 'MapDragManager.setDragProperties: drag bounds use the visible width centred on the 760 box.',
    from: 'e=Math.max(0,i.width-GameBase.STAGE_WIDTH),a=Math.max(0,i.height-GameBase.STAGE_HEIGHT);this._dragBounds=new he(-(i.right-(this._gameSpace.x+GameBase.STAGE_WIDTH)),',
    to: 'VW=globalThis.CT_VIEW_W||GameBase.STAGE_WIDTH,e=Math.max(0,i.width-VW),a=Math.max(0,i.height-GameBase.STAGE_HEIGHT);this._dragBounds=new he(-(i.right-(this._gameSpace.x+GameBase.STAGE_WIDTH+(VW-GameBase.STAGE_WIDTH)/2))-Math.max(0,VW-i.width)/2,',
  },
  {
    id: 'map-drag-bottom-pad',
    why: 'Phones: the bigger bottom bar covers more of the town; the page sets CT_VIEW_PAD_B so the map can scroll up that much more (0 on desktop).',
    from: '-(i.bottom-(this._gameSpace.y+GameBase.STAGE_HEIGHT)),e,a)}',
    to: '-(i.bottom-(this._gameSpace.y+GameBase.STAGE_HEIGHT-(globalThis.CT_VIEW_PAD_B||0))),e,a+(globalThis.CT_VIEW_PAD_B||0))}',
  },
  {
    id: 'tooltip-local-mouse',
    why: 'ActiveToolTip (car name on hover) used stage mouse coords inside the shifted GameBase; use parent.mouseX/Y.',
    from: 'updatePosition(i){this.stage&&(this.x=this.stage.mouseX,this.y=this.stage.mouseY)}',
    to: 'updatePosition(i){this.stage&&(this.parent?(this.x=this.parent.mouseX,this.y=this.parent.mouseY):(this.x=this.stage.mouseX,this.y=this.stage.mouseY))}',
  },
  {
    id: 'popup-centre-in-parent',
    why: 'AbstractPopup centres _popupBody with stage.stageWidth in the coords of the container it is added to: the stage (no addTo) or _addTo. Popups added via addTo inside the shifted 760 box (race "You Won!") landed half a shift right; subtract _addTo\'s stage x (0 for stage-level popups like "Axel wants to race").',
    from: 'this._popupBody.x=y((a.stageWidth-this._frame$as.width)/2)',
    to: 'this._popupBody.x=y((a.stageWidth-this._frame$as.width)/2-(function(o){for(var t=0;o&&o!==a;o=o.parent)t+=o.x;return t})(this._addTo))',
  },
  // --- things the game centres with stage.stageWidth inside a container; inside the shifted 760
  // box they land half a shift right. globalThis.__ctGX(o) (defined by cartown_hd.html) is the
  // object's x on the stage; 0 when the helper is absent or the box is not shifted.
  {
    id: 'confirm-dialog-centre',
    why: 'Car-picker / chest-key confirm dialogs (AdvCarPickerPopup, FastExperienceRaceCarPickerPopup, AdvChestDetailPopup) centred with stage width in popup coords.',
    from: 'this._confirm.x=this.stage.stageWidth/2-this._confirm.width/2',
    to: 'this._confirm.x=this.stage.stageWidth/2-this._confirm.width/2-(globalThis.__ctGX?globalThis.__ctGX(this):0)',
  },
  {
    id: 'youtube-popup-centre',
    why: 'YouTubeVideoPlayerPopup player centred with stage width in popup coords.',
    from: 'this._container$YouTubeVideoPlayerPopup.x=this.stage.stageWidth*.5-this._player.width*.5',
    to: 'this._container$YouTubeVideoPlayerPopup.x=this.stage.stageWidth*.5-this._player.width*.5-(globalThis.__ctGX?globalThis.__ctGX(this):0)',
  },
  {
    id: 'youtube-popup-dimmer',
    why: 'YouTubeVideoPlayerPopup dimmer started at the popup origin; start it at the stage left edge.',
    from: 'this._bg.graphics.beginFill(0,.5),this._bg.graphics.drawRect(0,0,this.stage.stageWidth,this.stage.stageHeight),this._bg.graphics.endFill(),this._player=',
    to: 'this._bg.graphics.beginFill(0,.5),this._bg.graphics.drawRect(-(globalThis.__ctGX?globalThis.__ctGX(this):0),0,this.stage.stageWidth,this.stage.stageHeight),this._bg.graphics.endFill(),this._player=',
  },
  {
    id: 'confirm-dialog-backdrop',
    why: 'ConfirmDialog backdrop drawn from its parent origin; start it at the stage left edge.',
    from: 'this._backDrop.graphics.drawRect(0,0,this.stage.stageWidth,this.stage.stageWidth)',
    to: 'this._backDrop.graphics.drawRect(-(globalThis.__ctGX?globalThis.__ctGX(this.parent):0),0,this.stage.stageWidth,this.stage.stageWidth)',
  },
  {
    id: 'promo-dock-box-edge',
    why: 'PromoDock was placed at stage width - 6 inside the box (off-screen when wide); use the box edge (760 - 6). The HD layout pins it to the screen edge.',
    from: 'this._promoHolder.x=this.stage.stageWidth-6',
    to: 'this._promoHolder.x=754',
  },
  {
    id: 'cta-blackout-bg',
    why: 'CTABlackout (tutorial/CTA highlight) dark layer drawn from its own origin; start at the stage left edge.',
    from: 'this._bg.graphics.beginFill(0,.3),this._bg.graphics.drawRect(0,0,this.stage.stageWidth,this.stage.stageHeight)',
    to: 'this._bg.graphics.beginFill(0,.3),this._bg.graphics.drawRect(-(globalThis.__ctGX?globalThis.__ctGX(this):0),0,this.stage.stageWidth,this.stage.stageHeight)',
  },
  {
    id: 'cta-blackout-cutout',
    why: 'CTABlackout cut-out circle centred with stage width in its own coords.',
    from: 'this._cutout.x=this.stage.stageWidth*.5,this._cutout.y=this.stage.stageHeight*.5,this.animateToPoint()',
    to: 'this._cutout.x=this.stage.stageWidth*.5-(globalThis.__ctGX?globalThis.__ctGX(this):0),this._cutout.y=this.stage.stageHeight*.5,this.animateToPoint()',
  },
  {
    id: 'cta-blackout-remove',
    why: 'CTABlackout closing animation aims at the stage centre in its own coords.',
    from: 'this._cutCenterPoint.x=this.stage.stageWidth*.5',
    to: 'this._cutCenterPoint.x=this.stage.stageWidth*.5-(globalThis.__ctGX?globalThis.__ctGX(this):0)',
  },
  // --- Edit Garage: things placed with stage (global) coordinates but added to GameBase, which
  // sits inside the shifted 760 box -> they landed half a shift right of the object.
  {
    id: 'edit-rotate-button',
    why: 'MemberMousingManager put the rotate button at the selected object\'s GLOBAL centroid inside GameBase; convert to GameBase coords.',
    from: 's=this._curFloorObj.localToGlobal(this._curFloorObj.centroid)',
    to: 's=this._gameBase.globalToLocal(this._curFloorObj.localToGlobal(this._curFloorObj.centroid))',
  },
  {
    id: 'edit-drag-preview',
    why: 'FloorObjDragManager / WallDragManager placed the drag preview at a GLOBAL tile point inside its parent (GameBase); convert to the preview\'s parent coords so it sits where the object will land.',
    from: 'this._tilePointGlobal=this._floorPlane.localToGlobal(this._tilePointLocal)',
    to: 'this._tilePointGlobal=((P,o)=>o&&o.parent?o.parent.globalToLocal(P):P)(this._floorPlane.localToGlobal(this._tilePointLocal),this._dragFloorObj||this._dragWall)',
  },
  {
    id: 'drag-point-hittest-global',
    why: 'Floor/wall drag managers read the pointer as _gameBase.mouseX/Y (GameBase coords) into _dragPointGlobal and then hit-test the floor with it as a STAGE point. In widescreen GameBase is shifted by CT_BOX_X, so the tile under the pointer was looked up ~half a screen to the left: a new car / mystery box / moved item landed beside the pointer. Convert to stage coords where it is used as one.',
    from: 'hitTestPoint(this._dragPointGlobal.x,this._dragPointGlobal.y',
    to: 'hitTestPoint(...(P=>[P.x,P.y])(this._gameBase.localToGlobal(this._dragPointGlobal))',
  },
  {
    id: 'drag-point-tile-global',
    why: 'Same as drag-point-hittest-global, for the floor tile lookup (floorPlane.globalToLocal of the drag point).',
    from: 'globalToLocal(this._dragPointGlobal)',
    to: 'globalToLocal(this._gameBase.localToGlobal(this._dragPointGlobal))',
  },
  {
    id: 'drag-drop-to-gamespace',
    why: 'On drop, FloorObjDragManager moved the dragged object (a child of GameBase) into GameSpace with gameSpace.globalToLocal(obj.x, obj.y), treating GameBase coords as stage coords. In widescreen that put a newly bought car / box CT_BOX_X to the left of where it was dropped (and of its grid tile). Convert from the object\'s parent first.',
    from: 'o=new x(this._dragFloorObj.x,this._dragFloorObj.y),c=this._gameSpace.globalToLocal(o)',
    to: 'o=new x(this._dragFloorObj.x,this._dragFloorObj.y),c=this._gameSpace.globalToLocal(this._dragFloorObj.parent?this._dragFloorObj.parent.localToGlobal(o):o)',
  },
  {
    id: 'edit-flooring-preview',
    why: 'FlooringDragManager placed the floor-tile preview at a GLOBAL tile point inside GameBase; convert to its parent coords.',
    from: 'this.tilePointGlobal=this._floorPlane.localToGlobal(this.tilePointLocal)',
    to: 'this.tilePointGlobal=((P,o)=>o&&o.parent?o.parent.globalToLocal(P):P)(this._floorPlane.localToGlobal(this.tilePointLocal),this.dragTile)',
  },
  // --- performance / console noise
  {
    id: 'bitmap-fill-pattern-cache',
    why: 'Shapes with bitmap fills created a NEW CanvasPattern on every draw (~55/frame, 800+/s), each a possible GPU upload; frames got slower the longer the game ran. Reuse one pattern per (source, bitmap version, repeat) via globalThis.__ctPattern (cartown_hd.html).',
    from: 'style:i.createPattern(n,e.repeat?_0x005216[608]:_0x005216[626])',
    to: 'style:(globalThis.__ctPattern?globalThis.__ctPattern(i,n,e.repeat,e.bitmap):i.createPattern(n,e.repeat?_0x005216[608]:_0x005216[626]))',
  },
  {
    id: 'grass-border-cache',
    why: 'Injected terrain module (__ctLocalGarageTerrain.drawSurface) pattern-filled the textured grass around the town every frame: ~70% of frame time at 2x. Route "grass" surfaces through globalThis.__ctGrassCache (cartown_hd.html), which renders them once into a screen-sized cache and blits it while camera + canvas are unchanged.',
    from: 'function drawSurface(object, ctx, transform, colorTransform) {',
    to: 'function drawSurface(object, ctx, transform, colorTransform) { const __s = surfaces.get(object); if (__s && __s.kind === "grass" && globalThis.__ctGrassCache && !(globalThis.__ctTerrainOff && globalThis.__ctTerrainOff("grass"))) return globalThis.__ctGrassCache(drawSurfaceRaw, object, ctx, transform, colorTransform); return drawSurfaceRaw(object, ctx, transform, colorTransform); }\n    function drawSurfaceRaw(object, ctx, transform, colorTransform) {',
  },
  // --- 3D avatars (Away3D drawn as one canvas path per triangle)
  {
    id: 'triangle-seam-pad',
    why: 'Each 3D triangle is filled as its own anti-aliased path, leaving hairline gaps between neighbours. The yellow hover glow shows through the gaps, so avatars looked like a wireframe. Grow each triangle path ~1.5 units (0.8 still showed faint lines at 100% zoom) from its centre (texture matrix still uses the true corners) so neighbours overlap. globalThis.__ctTriPad overrides the amount (0 = off).',
    from: 'let u=new Path2D;u.moveTo(p[0][0],p[0][1]),u.lineTo(p[1][0],p[1][1]),u.lineTo(p[2][0],p[2][1]),u.closePath();',
    to: 'let u=new Path2D;{const __d=globalThis.__ctTriPad??1.5,__cx=(p[0][0]+p[1][0]+p[2][0])/3,__cy=(p[0][1]+p[1][1]+p[2][1])/3,__q=p.map(([x,y])=>{const dx=x-__cx,dy=y-__cy,l=Math.hypot(dx,dy)||1;return[x+dx/l*__d,y+dy/l*__d]});u.moveTo(__q[0][0],__q[0][1]),u.lineTo(__q[1][0],__q[1][1]),u.lineTo(__q[2][0],__q[2][1]),u.closePath();}',
  },
  // --- portraits
  {
    id: 'friend-picture-nopic-hook',
    why: 'FriendPicture (portrait above customer cars, leaderboards...) used a brown frame, black inside when the picture URL is empty. Let the page (globalThis.__ctNoPic, cartown_hd.html) use the friends-bar grey-blue frame, with the "?" silhouette when there is no picture.',
    from: 'getPicture(){globalThis.__as3Boolean(this._picSquare)&&globalThis.__as3Boolean(this._picSquare.length)&&(this.picLoader=PersistentResourceManager',
    to: 'getPicture(){globalThis.__ctNoPic&&globalThis.__ctNoPic(this);globalThis.__as3Boolean(this._picSquare)&&globalThis.__as3Boolean(this._picSquare.length)&&(this.picLoader=PersistentResourceManager',
  },
  {
    id: 'friend-picture-loaded-hook',
    why: 'After a FriendPicture photo loads, let the page fit it into the friends-bar frame opening (globalThis.__ctNoPic).',
    from: 'this._picHolder.addChild(new UserIconImage(a.content,53,53))}}setPicture',
    to: 'this._picHolder.addChild(new UserIconImage(a.content,53,53)),globalThis.__ctNoPic&&globalThis.__ctNoPic(this)}}setPicture',
  },
  // --- Test Drive car picker
  {
    id: 'testdrive-box-hook',
    why: 'TestDriveCarPickerPopup: the white car panel (x -24, 664 wide) did not line up with the header art (x 0, 728 wide), leaving an empty strip on the right. Let the page (globalThis.__ctTestDriveBox) size it to the header before the frame is fitted.',
    from: 'this._itemScroller.addEventListener(UserCarEvent.CAR_SELECTED,this.onCarSelect,!1,0,!0),this.addChild(e)}',
    to: 'this._itemScroller.addEventListener(UserCarEvent.CAR_SELECTED,this.onCarSelect,!1,0,!0),this.addChild(e),globalThis.__ctTestDriveBox&&globalThis.__ctTestDriveBox(this,a,e)}',
  },
  {
    id: 'testdrive-cars-hook',
    why: 'TestDriveCarPickerPopup: cars were left-aligned (2 cars in a 3-car strip). Let the page (globalThis.__ctTestDriveCars) centre them in the panel.',
    from: 'this._itemScroller.positionArrows(28,80),this.addChild(this._itemScroller)}',
    to: 'this._itemScroller.positionArrows(28,80),this.addChild(this._itemScroller),globalThis.__ctTestDriveCars&&globalThis.__ctTestDriveCars(this)}',
  },
  {
    id: 'invite-friend-pic-hook',
    why: 'Friendly Racing "Invite Friends!" cards showed a black square (a random neighbour photo that does not exist locally, on a black panel). Let the page (globalThis.__ctInvitePic) show the friends-bar "?" silhouette + frame instead, like empty customer portraits.',
    from: 'n!=null?a.imagePanel.target_mc.addChild(n):a.imagePanel.target_mc.addChild(new PicSquareNPC),',
    to: 'n!=null?a.imagePanel.target_mc.addChild(n):a.imagePanel.target_mc.addChild(new PicSquareNPC),globalThis.__ctInvitePic&&globalThis.__ctInvitePic(a),',
  },
  {
    id: 'race-card-pic-hooks',
    why: 'Friendly Racing friend cards (FriendRaceSprite) used the brown UIPictureBg frame; match the grey-blue friends-bar frame used for customer portraits. globalThis.__ctRaceCardPic (cartown_hd.html) runs when the picture is requested and when it has loaded.',
    from: 'getPicture(){PersistentResourceManager.getInstance().loadDisplayResource(this.neighbor.picSquare,this.handlePictureLoadComplete',
    to: 'getPicture(){globalThis.__ctRaceCardPic&&globalThis.__ctRaceCardPic(this);PersistentResourceManager.getInstance().loadDisplayResource(this.neighbor.picSquare,this.handlePictureLoadComplete',
  },
  {
    id: 'race-card-pic-loaded-hook',
    why: 'See race-card-pic-hooks: fit the loaded photo into the new frame.',
    from: 'n=new UserIconImage(a,53,53);this._gfx.friendPicture.addChild(n),this._gfx.friendPicture.visible=!0}',
    to: 'n=new UserIconImage(a,53,53);this._gfx.friendPicture.addChild(n),this._gfx.friendPicture.visible=!0,globalThis.__ctRaceCardPic&&globalThis.__ctRaceCardPic(this)}',
  },
  // --- car liveries
  {
    id: 'car-default-livery',
    why: 'Cars with a built-in livery (catalog dg, e.g. Brian\'s Supra = 166; 310 designs) never showed it: CarAssetsRetriever only loaded the "wrap" layer for player designs (graphicsID >= 10000). getWrapName already maps ids below 10000 to ugg/d/<id>_<view>.swf (fetched into downloaded_games/car_town_fbgw by tools/cartown_hd/fetch_real_art.py --liveries). Load it for any non-zero id.',
    from: 'e.graphicsID>=DC.GRAPHICS_CUTOFF&&this._assetList.push(_0x005216[474])',
    to: 'e.graphicsID>0&&this._assetList.push(_0x005216[474])',
  },
  // --- terrain textures (local add-on baked into the engine, not original art)
  {
    id: 'terrain-off-surface',
    why: 'The engine has a local add-on (__ctLocalGarageTerrain) that paints WebP textures over the grass border, parking and road. globalThis.__ctTerrainOff(kind) (cartown_hd.html) lets /cartown-hd fall back to the original flat art per kind.',
    from: 'const image = textures.get(surface.kind);',
    to: 'const image = globalThis.__ctTerrainOff && globalThis.__ctTerrainOff(surface.kind) ? null : textures.get(surface.kind);',
  },
  {
    id: 'terrain-off-map',
    why: 'Same switch for the textured town map background (kind "map").',
    from: 'const image = textures.get(backgrounds.get(bitmap));',
    to: 'const image = globalThis.__ctTerrainOff && globalThis.__ctTerrainOff(backgrounds.get(bitmap)) ? null : textures.get(backgrounds.get(bitmap));',
  },
  {
    id: 'map-drag-no-throttle',
    why: 'MapDragManager.onMouseMove only moved the camera if 67 ms had passed since the last move (~15 updates/s, a Flash-era limit), so dragging the town felt jerky. Move on every mouse move; cartown_hd.html redraws between game frames while dragging.',
    from: 'this._newMoveTS-this._lastMoveTS>67',
    to: 'this._newMoveTS-this._lastMoveTS>=0',
  },
  {
    id: 'quiet-login-trace',
    why: 'Converter debug trace: console.error START #n for every login step.',
    from: "console.error('[CT-GARAGE-V55] START #'",
    to: "(()=>{})('[CT-GARAGE-V55] START #'",
  },
  {
    id: 'quiet-login-trace-complete',
    why: 'Converter debug trace: console.error COMPLETE #n for every login step.',
    from: "console.error('[CT-GARAGE-V55] COMPLETE #'",
    to: "(()=>{})('[CT-GARAGE-V55] COMPLETE #'",
  },
  {
    id: 'quiet-login-trace-init',
    why: 'Converter debug trace at login.',
    from: "console.error('[CT-GARAGE-V55] LOGIN PROCESSOR INITIALIZED'",
    to: "(()=>{})('[CT-GARAGE-V55] LOGIN PROCESSOR INITIALIZED'",
  },
  {
    id: 'quiet-car-part-nocoords',
    why: 'Logged on every car draw with an optional part that has no coordinates (normal; the part is skipped).',
    from: 'console.error("[CT-V65] pieza sin coordenadas: "',
    to: '(()=>{})("[CT-V65] pieza sin coordenadas: "',
  },
  {
    id: 'quiet-car-part-repeat',
    why: 'Logged when a car part is listed twice (normal; the repeat is skipped).',
    from: 'console.error("[CT-V65] pieza repetida ignorada: "',
    to: '(()=>{})("[CT-V65] pieza repetida ignorada: "',
  },
  {
    id: 'font-fallback-stack',
    why: 'Fonts embedded in UI SWFs are glyph subsets registered under the real family name (e.g. "Arial Black" with ~10 letters); missing letters fell back to plain Arial, mixing two fonts in one line. Let cartown_hd.html supply a stack with a complete version of the same family second (globalThis.__ctFontStack).',
    from: 'function ZBa(t){let i=JBa[t];return i||',
    to: 'function ZBa(t){let i=JBa[t];if(!i&&globalThis.__ctFontStack){let s=globalThis.__ctFontStack(t);if(s)return s}return i||',
  },
  {
    id: 'race-bg-full-width',
    why: 'RacingPage background and red FOUL flash were drawn from the 760 box left edge; start them at -CT_BOX_X (set by cartown_hd.html) so races fill the wide screen.',
    from: 'this.graphics.drawRect(0,0,this.stage.stageWidth,this.stage.stageHeight),this._redout.graphics.beginFill(10158080,.8),this._redout.graphics.drawRect(0,0,this.stage.stageWidth,this.stage.stageHeight)',
    to: 'this.graphics.drawRect(-(globalThis.CT_BOX_X||0),0,this.stage.stageWidth,this.stage.stageHeight),this._redout.graphics.beginFill(10158080,.8),this._redout.graphics.drawRect(-(globalThis.CT_BOX_X||0),0,this.stage.stageWidth,this.stage.stageHeight)',
  },
  {
    id: 'race-results-cover-wide',
    why: 'Race results dimmer (_resultsPopupCover) only covered the 760 box; extend it by CT_BOX_X on both sides.',
    from: 'this._resultsPopupCover.graphics.drawRect(0,0,GameBase.STAGE_WIDTH,GameBase.STAGE_HEIGHT)',
    to: 'this._resultsPopupCover.graphics.drawRect(-(globalThis.CT_BOX_X||0),0,GameBase.STAGE_WIDTH+2*(globalThis.CT_BOX_X||0),GameBase.STAGE_HEIGHT)',
  },
  {
    id: 'race-foul-centre',
    why: 'FOUL message centred with stage.stageWidth inside the shifted box; subtract CT_BOX_X.',
    from: '(this.stage.stageWidth-this._foulMsg.width)/2',
    to: '((this.stage.stageWidth-this._foulMsg.width)/2-(globalThis.CT_BOX_X||0))',
  },
  {
    id: 'town-location-cars-left-view',
    why: 'Parked-car lists reach every location mediator; one for a place you already left has library=null and threw (TypeError). Skip it.',
    from: 'gotCarsPendingFB(e){var a=null,n=null;this.view.library.replaceContentsKeepUserModels(',
    to: 'gotCarsPendingFB(e){var a=null,n=null;if(!this.view.library)return;this.view.library.replaceContentsKeepUserModels(',
  },
  {
    id: 'town-location-cars-left-view-2',
    why: 'Same as above for the second step (gotCars).',
    from: 'gotCars(e){this.view.setUserCarLibrary(this.view.library)}',
    to: 'gotCars(e){this.view.library&&this.view.setUserCarLibrary(this.view.library)}',
  },
  {
    id: 'custom-graphics-png',
    why: 'Custom graphics save (CaptureCarRenders) sends each render as JPEG + a separate alpha mask; our converted-SWF format only takes PNG/JPG, so send PNG (keeps transparency) and let the local server store it as is.',
    from: 'this._jpegBytes=new JPGEncoder(e).encode(i)',
    to: 'this._jpegBytes=PNGEncoder.encode(i)',
  },
  {
    id: 'custom-graphics-part-compose',
    why: 'Custom graphics editor/save: each painted car part was a LAYER-blend sprite holding the whole 760x700 3D render + a mask + an ALPHA-blend copy of the part. This runtime first draws that wrong (raw grey mask, holes at the wheels) for ~2 s after every view change, and mirrored views came out empty. Compose it once into a plain part-sized bitmap instead (page helper __ctGfxPart; mirrors about the car\'s own bounds).',
    from: '(this._gfx||(this._gfx=new b,this._gfx.blendMode=He.LAYER,c=new K(e,we.NEVER,!0),s&&(c.scaleX=-1,c.x=c.width),this._gfx.addChild(c),p=new yt,p.graphics.beginFill(Math.floor(Math.random()*13421772),1),p.graphics.drawRect(0,0,this._srcBmd.width,this._srcBmd.height),p.x=-a.x+n.x,p.y=-a.y+n.y,this._gfx.addChild(p),this._gfx.mask=p,this._gfxAlpha=new K(this.base.bitmapData,we.NEVER,!0),this._gfxAlpha.x=-a.x+n.x,this._gfxAlpha.y=-a.y+n.y,this._gfxAlpha.blendMode=He.ALPHA,this._gfx.addChild(this._gfxAlpha),this.addChildAt(this._gfx,this.getChildIndex(this.shad))),this._gfx.x=a.x-n.x,this._gfx.y=a.y-n.y)',
    to: '(this._gfx||(this._gfx=globalThis.__ctGfxPart(this,e,a,n,s),this.addChildAt(this._gfx,this.getChildIndex(this.shad))))',
  },
  {
    id: 'custom-graphics-part-recompose',
    why: 'See custom-graphics-part-compose: painting / uploading updates the 3D render in place; recompose the part bitmaps so the preview follows.',
    from: 'updateTexture(e){this._liveTextureBmd=e,this._gfxPrepBmd&&(this._gfxPrepBmd.copyPixels(this._liveTextureBmd,this._liveTextureBmd.rect,new x),this._colladaCar.viewRender())}',
    to: 'updateTexture(e){this._liveTextureBmd=e,this._gfxPrepBmd&&(this._gfxPrepBmd.copyPixels(this._liveTextureBmd,this._liveTextureBmd.rect,new x),this._colladaCar.viewRender(),globalThis.__ctGfxRecompose&&globalThis.__ctGfxRecompose(this))}',
  },
  {
    id: 'lowered-car-tuck-wheels',
    why: 'Low suspension drops the body (9 px garage view, 20 px Edit Car view vs normal), but the near-side wheels are drawn on top of the body afterwards (handleOverbodyWheels), so their tops cover the fender instead of going up into the wheel arch. Draw them through the page helper __ctTuckWheels, which hides the tire where the lowered fender now sits; passes the drop vs normal ride height.',
    from: 'this._heightOffset),this.handleOverbodyWheels(d),',
    to: 'this._heightOffset),(globalThis.__ctTuckWheels&&this._userCar?globalThis.__ctTuckWheels(this,d,(carSuspensionOffset(this._userCar.rideHeight,3,d)-carSuspensionOffset(1,3,d))*(d?1.35:1)):this.handleOverbodyWheels(d)),',
  },
  {
    id: 'custom-graphics-pack-parts',
    why: 'Custom graphics editor (EditCarDisplay.processPart) only drew parts in retriever.loaderList (loaded one by one). When a body-kit pack also has bodykit_np/_under, the paintable bodykit_<n> comes from the pack and is never in that list, so the editor left a hole (e.g. Shelby GT500 front bumper; 805 original packs are like this). Also accept the car\'s own pack body kit / hood / wing.',
    from: '!e||!e.contentLoaderInfo||this.retriever.loaderList.indexOf(e)==-1?!1:',
    to: '!e||!e.contentLoaderInfo||this.retriever.loaderList.indexOf(e)==-1&&!(this._assetsCollection&&(e===this._assetsCollection.bodykit||e===this._assetsCollection.hood||e===this._assetsCollection.wing))?!1:',
  },
  {
    id: 'big-overlay-click-through',
    why: 'Runtime lets clicks pass through transparent pixels of a Bitmap, but treats any Bitmap over 600k px as solid. Town locations put a full-map 3000x2610 overlay (building, lamps, trees) above the parking lot, so taps on parked cars never arrived. A huge Bitmap that is not the bottom layer of its parent now lets clicks through.',
    from: 'if(!a||a._disposed||a.width*a.height>rNa)return!1',
    to: 'if(!a||a._disposed)return!1;if(a.width*a.height>rNa)return!!(t._parent&&t._parent._children&&t._parent._children[0]!==t)',
  },
  {
    id: 'tutorial-spotlight-box',
    why: 'The beginner tutorial (BeginnerTutorialV6) puts its spotlight (CTABlackout, on the stage) at fixed points of the original 760x700 game area, e.g. (361,320) for the lift. On a wide screen that area starts CT_BOX_X further right, so the circle landed beside its target. Shift the point into the box (page helper __ctBoxPoint).',
    from: 'this._doc.focusPoint(this._diameter,this._displayPoint)',
    to: 'this._doc.focusPoint(this._diameter,globalThis.__ctBoxPoint?globalThis.__ctBoxPoint(this._displayPoint):this._displayPoint)',
  },
  {
    id: 'tutorial-stage-arrow-box',
    why: 'Same for the tutorial arrows it places straight on the stage at fixed points (AddArrowToStage): add the box offset.',
    from: 'this._arrow.x=this._x$as,this._arrow.y=this._y$as,this._stage$as.addChild(this._arrow)',
    to: 'this._arrow.x=this._x$as+(globalThis.CT_BOX_X||0),this._arrow.y=this._y$as,this._stage$as.addChild(this._arrow)',
  },
  {
    id: 'tutorial-popup-layer-box',
    why: 'The tutorial\'s Rusty popup holder sits on the stage at x 0 and places Rusty at fixed x in the original 760 area (RIGHT_X), so on a wide screen he stood over the lift the spotlight points at. Start the holder at the box (CT_BOX_X) and let the page keep it there (__ctTutorialLayer).',
    from: 'this.advancedPopupManager.container.stage.addChild(this._tutorialPopupHolder)',
    to: 'this.advancedPopupManager.container.stage.addChild((globalThis.__ctTutorialLayer=this._tutorialPopupHolder,this._tutorialPopupHolder.x=globalThis.CT_BOX_X||0,this._tutorialPopupHolder))',
  },
  {
    id: 'auto-scroll-remember',
    why: 'MapDragManager.autoMapDrag (tutorial ScrollMapProcess) moves the map with a 0.7 s tween on a helper object that writes gameSpace.x/y on every update. Remember that helper on the gameSpace so a zoom can finish it first (patch zoom-finishes-auto-scroll).',
    from: 'addDragListeners(i){i!=null?TweenLite.to(i,.7,{',
    to: 'addDragListeners(i){i!=null?(this._gameSpace.__ctAutoDrag=i,TweenLite.to(i,.7,{',
  },
  {
    id: 'auto-scroll-remember-close',
    why: 'Closes the bracket opened by auto-scroll-remember.',
    from: 'onUpdate:this.onAutomatedMove,onUpdateParams:[i]}):(',
    to: 'onUpdate:this.onAutomatedMove,onUpdateParams:[i]})):(',
  },
  {
    id: 'zoom-finishes-auto-scroll',
    why: 'The tutorial scrolls the map up (0.7 s tween), waits 1 s, then zooms in, and puts its spotlight at a fixed point that assumes the scroll ended first. Here the scroll tween can still be running when the zoom starts (killTweensOf(gameSpace) does not stop it, it tweens a helper object), so it kept writing its old end position over the zoom: the camera ended ~100 px off and the spotlight missed the lift (timing dependent). Before zooming, jump an unfinished automatic scroll to its end, as the original timing would have.',
    from: 'tweenZoom(e){e=globalThis.__cn(e);var a=NaN,n=NaN,s=NaN,o=NaN;TweenLite.killTweensOf(this._gameSpace);',
    to: 'tweenZoom(e){e=globalThis.__cn(e);var a=NaN,n=NaN,s=NaN,o=NaN;TweenLite.killTweensOf(this._gameSpace);var AD=this._gameSpace.__ctAutoDrag;AD&&(this._gameSpace.__ctAutoDrag=null,TweenLite.killTweensOf(AD),this._gameSpace.x=AD.destX,this._gameSpace.y=AD.destY);',
  },
  {
    id: 'friend-race-keep-answered',
    why: 'Answering a friend\'s race challenge (RaceAFriendPage): once the answer is on the server the race list may refresh while the results are still up (isRacing is already false), and the refresh leaves the friend without that race (the server lists a challenge to answer only until it is answered; listing it longer would show it as incoming again). Done then crashed on opponent.race (null.userCar2) and the reply message (raceendanswermessage) was never sent. Remember the race when accepting and put it back for Done and for closing the results.',
    from: 'acceptChallengeOnServer(){var e=new RacingEvent(RacingEvent.ACCEPT_CHALLENGE_ON_SERVER,this._opponent,this._userCar)',
    to: 'acceptChallengeOnServer(){this._ctRace=this._opponent.race;var e=new RacingEvent(RacingEvent.ACCEPT_CHALLENGE_ON_SERVER,this._opponent,this._userCar)',
  },
  {
    id: 'friend-race-garage-button',
    why: 'The Race button in a friend\'s garage (RacingEvent.CHALLENGE_FRIEND) always started a new challenge, unless our own challenge to them was still unanswered ("already pending"). When the friend had challenged us, the page then answered that race in challenger mode (racestartanswer, then raceendchallenge); when our challenge had its results waiting, it tried to answer our own race and the server refused (Oops). Do what the friend list does for those states: open their challenge (VIEW) or our results (RESULTS).',
    from: 'handleChallengeFriend(e){if(this._practiceOnlyMode=!1,this.closeAbstractPopup(),this.checkIfHasPending(e.neighbor)){this.showAlreadyPending();return}',
    to: 'handleChallengeFriend(e){var CR=e.neighbor&&e.neighbor.race;if(CR&&e.neighbor.id==CR.userID1&&!CR.hasUser2Raced&&!CR.isDeclined){this.handleViewChallenge(e);return}if(CR&&e.neighbor.id==CR.userID2&&(CR.hasUser2Raced||CR.isDeclined)){this.handleViewResults(e);return}if(this._practiceOnlyMode=!1,this.closeAbstractPopup(),this.checkIfHasPending(e.neighbor)){this.showAlreadyPending();return}',
  },
  {
    id: 'friend-race-keep-answered-done',
    why: 'Done after answering: put the remembered race back (patch friend-race-keep-answered).',
    from: 'handleDoneRacing(e){var a=null;this._myResults.visible=!1,this._challenged?(this._opponent.race.userCar2=this._userCar',
    to: 'handleDoneRacing(e){var a=null;this._challenged&&this._opponent&&!this._opponent.race&&this._ctRace&&(this._opponent.race=this._ctRace);this._myResults.visible=!1,this._challenged?(this._opponent.race.userCar2=this._userCar',
  },
  {
    id: 'friend-race-keep-answered-close',
    why: 'Closing the answer results (sends the reply message, needs race.raceID): put the remembered race back first (patch friend-race-keep-answered).',
    from: 'this._challenged&&(this.sendChallengeeMessage(),this._opponent.race.hasUser2Raced=!0,this.removeRace())',
    to: 'this._challenged&&(this._opponent&&!this._opponent.race&&this._ctRace&&(this._opponent.race=this._ctRace),this.sendChallengeeMessage(),this._opponent.race.hasUser2Raced=!0,this.removeRace(),this._ctRace=null)',
  },
  {
    id: 'real-rims-over-recovered',
    why: 'The bundle\'s rims add-on (recoveredRimGraphics, "aros y suspension") rebuilds ~940 rim pictures (<rim>_i_a garage/road, <rim>_a_a Edit Car) instead of loading them, and slants them ([1.06,-0.30,..] / [1.12,0.085,..]) to fit the low-res faces it was made for. The mirror download later brought the real converted art for most of them, and the slant turned those real rims to face backwards (RX-3 Race Edition, Dom\'s RX-7, Fire Truck; Pinto / Mustang / CRX were fine because their rims are not in the table). When the served art is the real picture (no "sintetica" mark), skip the rebuild and load it as is. The list is computed from assets/ when this file loads (REAL_RIMS); after rebuilding the art, touch this file so the engine is rebuilt. Other-side pictures (_i_b, mirrored for invertible cars) still come from the add-on.',
    from: 'let entry = recoveredRimGraphics.entries[name];\n    if (entry === undefined) return null;',
    to: 'let entry = recoveredRimGraphics.entries[name];\n    if (entry === undefined || (globalThis.__ctRealRims ??= new Set(' + JSON.stringify(REAL_RIMS) + ')).has(name)) return null;',
  },
  {
    id: 'route66-timer-labels-below-digits',
    why: 'Route 66 TIME LEFT panel (AdvCountdownHudView): the DAY / HR / MIN / SEC labels are placed at half the digit row\'s height minus 7. Here the flip digits measure 34 high (-3..31), so the labels landed at y 10, on top of the digits. Put them just under the digits (row height - 4 = 30; the row starts at 30, so the labels sit at 60..74). HR / MIN / SEC copy DAY\'s y. Patch route66-timer-panel-taller makes room for them.',
    from: 'this._daysFld.y=this._digitsHolder.height*.5-7',
    to: 'this._daysFld.y=this._digitsHolder.height-4',
  },
  {
    id: 'route66-prize-car-centred',
    why: 'Route 66 Prize / Grand Prize badges (AdvMilestoneDockIcon): TrimmedCarThumbnail centres the car on its own origin, and the badge adds it at prizeHolder (0,0). In the converted AdvGlobalDependencies.swf the prizeHolder\'s placeholder box is drawn from its top-left corner (0,0..64,40, the circle\'s centre is the box\'s centre), so the car sat 32 px left and 20 px up, half out of the circle. Put the car on the centre of the placeholder box (no change when a library draws it centred on 0,0).',
    from: 'u.addEventListener(TrimmedCarContainerEvent.READY,this.onTrimmedImageReady),h.prizeHolder.addChild(u)',
    to: 'u.addEventListener(TrimmedCarContainerEvent.READY,this.onTrimmedImageReady),(p=>{var b=p.getBounds(p);u.x=b.x+b.width/2,u.y=b.y+b.height/2,p.addChild(u)})(h.prizeHolder)',
  },
  {
    id: 'route66-prize-badge-centred',
    why: 'The same badges centre themselves with x = -width/2, y = -height/2, which assumes the drawing starts at 0,0. In the converted AdvMilestoneDockIconGfx the circle is drawn from -6 and the labels from -8, so the badge sat 8 px left and the circle was clipped at the left screen edge (dock x = 46). Centre on the drawing\'s real bounds.',
    from: 'h=this._content$as,h.x=-h.width*.5,h.y=-h.height*.5,this.addContent(h)',
    to: 'h=this._content$as,h.x=-(h.getBounds(h).x+h.width*.5),h.y=-(h.getBounds(h).y+h.height*.5),this.addContent(h)',
  },
  {
    id: 'route66-timer-panel-taller',
    why: 'The TIME LEFT panel background (AdventureCountdownGfx.bg) is 70 high and ends right under the digits; stretch it to 84 so the DAY / HR / MIN / SEC labels moved under the digits (patch route66-timer-labels-below-digits) sit inside it.',
    from: 'this._countdownHud=new AdventureCountdownGfx,this.addChild(this._countdownHud)',
    to: 'this._countdownHud=new AdventureCountdownGfx,this._countdownHud.bg&&(this._countdownHud.bg.scaleY=1.2),this.addChild(this._countdownHud)',
  },
];

/** Apply PATCHES to the original bundle text. Returns { js, report }. */
function buildHdBundle(original) {
  let js = original;
  const patches = PATCHES.map(p => {
    const count = js.split(p.from).length - 1;
    if (count > 0) js = js.split(p.from).join(p.to);
    return { id: p.id, matches: count, why: p.why };
  });
  let syntaxOk = true, syntaxError = null;
  try {
    new vm.Script(js, { filename: 'car_town_engine_bundle.hd.js' });
  } catch (e) {
    syntaxOk = false;
    syntaxError = e.message;
    js = original; // never serve a broken engine
  }
  return {
    js,
    report: {
      builtAt: new Date().toISOString(),
      syntaxOk,
      syntaxError,
      servingPatched: syntaxOk,
      missing: patches.filter(p => p.matches === 0).map(p => p.id),
      patches,
    },
  };
}

module.exports = { PATCHES, buildHdBundle };
