(function () {
  "use strict";

  var hostScriptFile = $.fileName;
  var nyaworksJson = $.global.JSON;

  // Some AE 2025 ExtendScript sessions do not expose native JSON. Keep the
  // CEP contract alive with a small ES3-compatible fallback for plain data.
  if (!nyaworksJson) {
    nyaworksJson = {
      stringify: function (value) {
        function escapeString(text) {
          return String(text)
            .replace(/\\/g, "\\\\")
            .replace(/\"/g, "\\\"")
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n")
            .replace(/\t/g, "\\t");
        }

        function serialize(item) {
          var key;
          var parts;
          if (item === null) return "null";
          if (typeof item === "string") return '\"' + escapeString(item) + '\"';
          if (typeof item === "number") return isFinite(item) ? String(item) : "null";
          if (typeof item === "boolean") return item ? "true" : "false";
          if (typeof item === "undefined") return "null";
          if (item instanceof Array) {
            parts = [];
            for (key = 0; key < item.length; key += 1) parts.push(serialize(item[key]));
            return "[" + parts.join(",") + "]";
          }
          if (typeof item === "object") {
            parts = [];
            for (key in item) {
              if (item.hasOwnProperty && !item.hasOwnProperty(key)) continue;
              if (typeof item[key] === "undefined" || typeof item[key] === "function") continue;
              parts.push('\"' + escapeString(key) + '\":' + serialize(item[key]));
            }
            return "{" + parts.join(",") + "}";
          }
          return "null";
        }

        return serialize(value);
      },
      parse: function (text) {
        return eval("(" + text + ")");
      }
    };
    $.global.JSON = nyaworksJson;
  }
  var JSON = nyaworksJson;

  function getHostInfo() {
    return JSON.stringify({
      name: app.name,
      version: app.version,
      projectName: app.project ? app.project.file && app.project.file.name : null
    });
  }

  // alpha.2 checks this exact compatibility ID before reloading its UI.
  // Keep it stable across releases. NYAWORKS.version identifies the build.
  function getHostRevision() {
    return "precompose-hierarchy-host-20261019-1";
  }

  function openDataDirectory() {
    try {
      var folder = new Folder(Folder.userData.fsName + "/NYAWORKS");

      if (!folder.exists && !folder.create()) {
        return JSON.stringify({ ok: false });
      }

      return JSON.stringify({
        ok: folder.execute(),
        path: folder.fsName
      });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        error: error && error.toString ? error.toString() : "Unknown error"
      });
    }
  }

  function createResourceSource(id, resourceType, name, relativePath) {
    var folder = new Folder(Folder.startup.fsName + "/" + relativePath);
    var exists = folder.exists;

    return {
      id: "ae-default:" + id,
      kind: "ae-default",
      resourceType: resourceType,
      name: name,
      path: folder.fsName,
      enabled: true,
      hostVersion: app.version,
      status: exists ? "ready" : "missing",
      lastScannedAt: null,
      lastError: exists ? null : "missing"
    };
  }

  function getCurrentResourceSources() {
    try {
      return JSON.stringify({
        ok: true,
        version: app.version,
        sources: [
          createResourceSource("scripts", "script", "AE Scripts", "Scripts"),
          createResourceSource(
            "scriptui-panels",
            "panel",
            "ScriptUI Panels",
            "Scripts/ScriptUI Panels"
          ),
          createResourceSource("startup", "startup", "Startup", "Scripts/Startup")
        ]
      });
    } catch (error) {
      return JSON.stringify({ ok: false });
    }
  }

  function decodeResourcePayload(encodedPayload) {
    return JSON.parse(decodeURIComponent(encodedPayload));
  }

  function hasAllowedExtension(filename, resourceType) {
    var allowed = {
      script: ["jsx", "jsxbin", "js"],
      panel: ["jsx", "jsxbin", "js"],
      startup: ["jsx", "jsxbin", "js"],
      preset: ["ffx"],
      expression: ["jsx", "json", "txt"]
    };
    var safeFilename = filename ? String(filename) : "";
    var lastDot = safeFilename.lastIndexOf(".");
    var extension = lastDot >= 0
      ? safeFilename.substring(lastDot + 1).toLowerCase()
      : "";
    var candidates = allowed[resourceType] || [];
    var index;

    for (index = 0; index < candidates.length; index += 1) {
      if (candidates[index] === extension) {
        return true;
      }
    }

    return false;
  }

  function padDate(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function resourceEntryName(entry) {
    var value;

    if (typeof entry === "string") {
      value = entry;
    } else if (entry && typeof entry.name === "string") {
      value = entry.name;
    } else if (entry && entry.fsName) {
      value = String(entry.fsName);
    } else {
      return "";
    }

    value = value.replace(/\\/g, "/");
    return value.substring(value.lastIndexOf("/") + 1);
  }

  function isResourceFolderEntry(entry) {
    return !!entry && (
      entry instanceof Folder ||
      typeof entry.getFiles === "function"
    );
  }

  function toIsoDate(value) {
    if (!(value instanceof Date)) {
      return null;
    }

    return (
      value.getUTCFullYear() +
      "-" +
      padDate(value.getUTCMonth() + 1) +
      "-" +
      padDate(value.getUTCDate()) +
      "T" +
      padDate(value.getUTCHours()) +
      ":" +
      padDate(value.getUTCMinutes()) +
      ":" +
      padDate(value.getUTCSeconds()) +
      ".000Z"
    );
  }

  function collectResourceFiles(folder, resourceType, relativePath, items, depth) {
    var children;
    var index;
    var child;
    var childName;
    var childRelativePath;

    if (depth > 24 || items.length >= 5000) {
      return;
    }

    children = folder.getFiles() || [];
    for (index = 0; index < children.length && items.length < 5000; index += 1) {
      child = children[index];
      childName = resourceEntryName(child);
      if (!childName) {
        continue;
      }
      childRelativePath = relativePath
        ? relativePath + "/" + childName
        : childName;

      if (isResourceFolderEntry(child)) {
        collectResourceFiles(
          child,
          resourceType,
          childRelativePath,
          items,
          depth + 1
        );
      } else if (
        (child instanceof File || typeof child === "string" || (child && typeof child.name === "string")) &&
        hasAllowedExtension(childName, resourceType)
      ) {
        items.push({
          relativePath: childRelativePath,
          modifiedAt: toIsoDate(child.modified)
        });
      }
    }
  }

  function scanResourceSource(encodedPayload) {
    var payload;
    var folder;
    var resources = [];

    try {
      payload = decodeResourcePayload(encodedPayload);
      if (!payload || !payload.id || !payload.path || !payload.resourceType) {
        return JSON.stringify({
          sourceId: payload && payload.id ? payload.id : "",
          status: "error",
          resources: [],
          errorCode: "scan-failed"
        });
      }

      folder = new Folder(payload.path);
      if (!folder.exists) {
        return JSON.stringify({
          sourceId: payload.id,
          status: "missing",
          resources: [],
          errorCode: "missing"
        });
      }

      collectResourceFiles(folder, payload.resourceType, "", resources, 0);
      return JSON.stringify({
        sourceId: payload.id,
        status: "ready",
        resources: resources
      });
    } catch (error) {
      return JSON.stringify({
        sourceId: payload && payload.id ? payload.id : "",
        status: "error",
        resources: [],
        errorCode: "scan-failed"
      });
    }
  }

  function chooseResourceDirectory() {
    try {
      var folder = Folder.selectDialog("Choose a NYAWORKS resource directory");
      return folder
        ? JSON.stringify({ status: "selected", path: folder.fsName })
        : JSON.stringify({ status: "cancelled", path: null });
    } catch (error) {
      return JSON.stringify({ status: "error", path: null });
    }
  }

  function openResourceDirectory(encodedPayload) {
    var payload;
    var folder;
    var systemPath;
    var osName;

    try {
      payload = decodeResourcePayload(encodedPayload);
      if (!payload || !payload.path) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      folder = new Folder(payload.path);
      if (!folder.exists) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      systemPath = String(folder.fsName).replace(/"/g, "\\\"");
      osName = $.os ? String($.os) : "";
      if (typeof system !== "undefined" && typeof system.callSystem === "function") {
        if (/Windows/i.test(osName)) {
          system.callSystem("explorer.exe \"" + systemPath + "\"");
        } else if (/Macintosh|Mac OS/i.test(osName)) {
          system.callSystem("open \"" + systemPath + "\"");
        } else {
          system.callSystem("xdg-open \"" + systemPath + "\"");
        }
      } else if (typeof folder.execute === "function") {
        folder.execute();
      } else {
        return JSON.stringify({ ok: false, reason: "host-error", detail: "No folder opener available" });
      }

      return JSON.stringify({ ok: true, path: folder.fsName });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function decodeResourceFileActionPayload(encodedPayload) {
    try {
      return JSON.parse(decodeURIComponent(encodedPayload));
    } catch (error) {
      return null;
    }
  }

  function isUnsafeResourceFilePath(path) {
    return !path || /[\x00-\x1f"]/.test(String(path));
  }

  function revealResourceFile(encodedPayload) {
    var payload;
    var path;
    var file;
    var systemPath;

    try {
      payload = decodeResourceFileActionPayload(encodedPayload);
      if (!payload || isUnsafeResourceFilePath(payload.path)) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      path = decodeResourceFilePath(payload.path);
      if (isUnsafeResourceFilePath(path)) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      file = new File(path);
      if (!file.exists || isUnsafeResourceFilePath(file.fsName)) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }
      if (
        /Windows/i.test($.os ? String($.os) : "") &&
        typeof system !== "undefined" &&
        typeof system.callSystem === "function"
      ) {
        systemPath = String(file.fsName);
        try {
          var selectResult = system.callSystem("explorer.exe /select,\"" + systemPath + "\"");
          if (typeof selectResult === "string" && selectResult.length > 0) {
            throw new Error(selectResult);
          }
          return JSON.stringify({ ok: true, path: file.fsName });
        } catch (selectError) {
          // Explorer can fail without throwing a useful error; use the folder
          // opener below so the resource remains reachable in AE.
        }
      }

      if (file.parent && typeof file.parent.execute === "function") {
        try {
          file.parent.execute();
          return JSON.stringify({
            ok: true,
            path: file.fsName,
            fallback: "folder"
          });
        } catch (folderError) {
          // Fall through to the structured failure below.
        }
      }

      return JSON.stringify({ ok: false, reason: "system-open-failed" });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "system-open-failed",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function canOpenResourceFile(resourceType, filename) {
    var lowerName = String(filename || "").toLowerCase();
    if (resourceType === "expression") {
      return /\.(jsx|txt|json)$/.test(lowerName);
    }
    if (resourceType === "script" || resourceType === "startup") {
      return /\.(jsx|js)$/.test(lowerName);
    }
    return false;
  }

  function openResourceFile(encodedPayload) {
    var payload;
    var path;
    var file;

    try {
      payload = decodeResourceFileActionPayload(encodedPayload);
      if (!payload || isUnsafeResourceFilePath(payload.path)) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      path = decodeResourceFilePath(payload.path);
      if (isUnsafeResourceFilePath(path)) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      file = new File(path);
      if (!file.exists) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }
      if (!canOpenResourceFile(payload.resourceType, file.name)) {
        return JSON.stringify({ ok: false, reason: "unsupported-file-type" });
      }
      if (typeof file.execute !== "function" || file.execute() !== true) {
        return JSON.stringify({ ok: false, reason: "system-open-failed" });
      }

      return JSON.stringify({ ok: true, path: file.fsName });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "system-open-failed",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function reloadHostScript() {
    try {
      $.evalFile(hostScriptFile);
      return JSON.stringify({ ok: true });
    } catch (error) {
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  var TEXT_EDITOR_APPEARANCE_SECTION = "NYAWORKS";
  var TEXT_EDITOR_APPEARANCE_KEY = "textEditorAppearance";

  function isSupportedTextEditorTheme(themeId) {
    return themeId === "obsidian-cyan" ||
      themeId === "nebula-violet" ||
      themeId === "molten-amber" ||
      themeId === "deep-emerald" ||
      themeId === "sakura-night-pink";
  }

  function isSupportedTextEditorLanguage(languageId) {
    return languageId === "zh-CN" ||
      languageId === "zh-TW" ||
      languageId === "en" ||
      languageId === "ja" ||
      languageId === "ko";
  }

  function normalizeTextEditorAppearance(value) {
    if (!value ||
      !isSupportedTextEditorTheme(value.themeId) ||
      !isSupportedTextEditorLanguage(value.languageId)) {
      return null;
    }
    return {
      themeId: String(value.themeId),
      languageId: String(value.languageId)
    };
  }

  function setTextEditorAppearance(encodedPayload) {
    var appearance;
    try {
      appearance = normalizeTextEditorAppearance(
        JSON.parse(decodeURIComponent(encodedPayload || ""))
      );
      if (!appearance) {
        return JSON.stringify({ ok: false, reason: "invalid-appearance" });
      }
      app.settings.saveSetting(
        TEXT_EDITOR_APPEARANCE_SECTION,
        TEXT_EDITOR_APPEARANCE_KEY,
        JSON.stringify(appearance)
      );
      return JSON.stringify({ ok: true });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function getTextEditorAppearance() {
    var stored;
    var appearance;
    try {
      if (!app.settings.haveSetting(
        TEXT_EDITOR_APPEARANCE_SECTION,
        TEXT_EDITOR_APPEARANCE_KEY
      )) {
        return JSON.stringify({ ok: false, reason: "not-set" });
      }
      stored = app.settings.getSetting(
        TEXT_EDITOR_APPEARANCE_SECTION,
        TEXT_EDITOR_APPEARANCE_KEY
      );
      appearance = normalizeTextEditorAppearance(JSON.parse(stored));
      if (!appearance) {
        return JSON.stringify({ ok: false, reason: "invalid-appearance" });
      }
      return JSON.stringify({ ok: true, appearance: appearance });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function decodeSearchPayload(encodedPayload) {
    return JSON.parse(decodeURIComponent(encodedPayload));
  }

  function decodeResourceFilePath(path) {
    var value = path == null ? "" : String(path);
    var segments = value.split("/");
    var index;

    for (index = 0; index < segments.length; index += 1) {
      try {
        segments[index] = decodeURIComponent(segments[index]);
      } catch (error) {
        // Keep only the malformed segment intact and decode the rest of the path.
      }
    }

    return segments.join("/");
  }

  function getCurrentEffects() {
    var effects = [];
    var seen = {};
    var installed;
    var installedCount;
    var installedEffect;
    var installedMatchName;
    var installedName;
    var matchNames = [
      "ADBE Gaussian Blur 2",
      "ADBE Fill",
      "ADBE Drop Shadow",
      "ADBE Tint"
    ];
    var names = ["Gaussian Blur", "Fill", "Drop Shadow", "Tint"];
    var aliases = [
      ["高斯模糊", "高斯模糊 2", "gaussian blur"],
      ["填充", "纯色填充", "填充效果"],
      ["投影", "阴影", "drop shadow"],
      ["色调", "色调映射", "tint"]
    ];
    var index;

    try {
      installed = app && app.effects;
      installedCount = Number(installed && (installed.numItems || installed.length) || 0);
      for (index = 1; index <= installedCount; index += 1) {
        installedEffect = installed.item
          ? installed.item(index)
          : installed[index - 1];
        if (!installedEffect) continue;
        installedMatchName = String(installedEffect.matchName || "");
        installedName = String(installedEffect.displayName || installedEffect.name || "");
        if (!installedMatchName || !installedName || seen[installedMatchName]) continue;
        seen[installedMatchName] = true;
        effects.push({
          id: "effect:" + installedMatchName,
          name: installedName,
          matchName: installedMatchName,
          aliases: []
        });
      }
    } catch (ignoreInstalledEffects) {}

    for (index = 0; index < matchNames.length; index += 1) {
      if (!seen[matchNames[index]]) {
        seen[matchNames[index]] = true;
        effects.push({
          id: "effect:" + matchNames[index],
          name: names[index],
          matchName: matchNames[index],
          aliases: aliases[index]
        });
      }
    }

    return JSON.stringify({ ok: true, effects: effects });
  }

  function runSearchScript(encodedPayload) {
    var payload;
    try {
      payload = decodeSearchPayload(encodedPayload);
      if (!payload || !payload.path) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }
      var file = new File(decodeResourceFilePath(payload.path));
      if (!file.exists) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      if (
        payload.resourceType === "panel" &&
        app &&
        typeof app.findMenuCommandId === "function" &&
        typeof app.executeCommand === "function"
      ) {
        var scriptName = decodeResourceFilePath(file.name).replace(/\.[^.]+$/, "");
        var commandId = app.findMenuCommandId(scriptName);
        if (commandId > 0) {
          app.executeCommand(commandId);
          return JSON.stringify({ ok: true });
        }
      }

      // A ScriptUI panel file is still a valid JSX resource. When AE has not
      // registered a menu command for it yet, execute the file directly so
      // the resource remains usable from the library.
      $.evalFile(file);
      return JSON.stringify({ ok: true });
    } catch (error) {
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  function selectedLayers() {
    return app.project && app.project.activeItem && app.project.activeItem.selectedLayers
      ? app.project.activeItem.selectedLayers
      : [];
  }

  function applySearchPreset(encodedPayload) {
    var payload;
    var layers;
    var index;
    try {
      payload = decodeSearchPayload(encodedPayload);
      if (!payload || !payload.path) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }
      var file = new File(decodeResourceFilePath(payload.path));
      layers = selectedLayers();
      if (!file.exists) return JSON.stringify({ ok: false, reason: "invalid-resource" });
      if (!layers || layers.length === 0) return JSON.stringify({ ok: false, reason: "no-selected-layer" });
      app.beginUndoGroup("NYAWORKS Apply Preset");
      for (index = 0; index < layers.length; index += 1) layers[index].applyPreset(file);
      app.endUndoGroup();
      return JSON.stringify({ ok: true, updatedItems: layers.length });
    } catch (error) {
      try { app.endUndoGroup(); } catch (ignore) {}
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  function applyResourceExpression(encodedPayload) {
    var payload;
    var file;
    var content;
    var parsed;
    var item;
    var properties;
    var updatedProperties = 0;
    var index;
    var property;
    var undoStarted = false;

    try {
      payload = decodeSearchPayload(encodedPayload);
      if (!payload || !payload.path) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      file = new File(decodeResourceFilePath(payload.path));
      if (!file.exists) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }

      file.encoding = "UTF-8";
      if (!file.open("r")) {
        return JSON.stringify({ ok: false, reason: "invalid-resource" });
      }
      content = file.read();
      file.close();

      if (/\.json$/i.test(file.name)) {
        parsed = JSON.parse(content);
        content = parsed && typeof parsed.expression === "string"
          ? parsed.expression
          : parsed && typeof parsed.code === "string"
            ? parsed.code
            : "";
      }

      if (!content || !/\S/.test(content)) {
        return JSON.stringify({ ok: false, reason: "empty-expression" });
      }

      item = app.project && app.project.activeItem;
      properties = item && item.selectedProperties
        ? item.selectedProperties
        : [];

      for (index = 0; index < properties.length; index += 1) {
        if (properties[index] && properties[index].canSetExpression === true) {
          updatedProperties += 1;
        }
      }

      if (updatedProperties === 0) {
        return JSON.stringify({ ok: false, reason: "no-selected-property" });
      }

      app.beginUndoGroup("NYAWORKS Apply Expression");
      undoStarted = true;
      for (index = 0; index < properties.length; index += 1) {
        property = properties[index];
        if (property && property.canSetExpression === true) {
          property.expression = content;
        }
      }
      app.endUndoGroup();
      undoStarted = false;

      return JSON.stringify({
        ok: true,
        updatedItems: updatedProperties
      });
    } catch (error) {
      try {
        if (file && file.opened) {
          file.close();
        }
      } catch (ignoreFileClose) {}
      try {
        if (undoStarted) {
          app.endUndoGroup();
        }
      } catch (ignoreUndoClose) {}
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  function addSearchEffect(encodedPayload) {
    var payload;
    var layers;
    var index;
    try {
      payload = decodeSearchPayload(encodedPayload);
      layers = selectedLayers();
      if (!payload || !payload.matchName) return JSON.stringify({ ok: false, reason: "invalid-resource" });
      if (!layers || layers.length === 0) return JSON.stringify({ ok: false, reason: "no-selected-layer" });
      app.beginUndoGroup("NYAWORKS Add Effect");
      for (index = 0; index < layers.length; index += 1) layers[index].property("ADBE Effect Parade").addProperty(payload.matchName);
      app.endUndoGroup();
      return JSON.stringify({ ok: true });
    } catch (error) {
      try { app.endUndoGroup(); } catch (ignore) {}
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  function anchorPositionFraction(position) {
    var fractions = {
      "top-left": [0, 0],
      "top": [0.5, 0],
      "top-right": [1, 0],
      "left": [0, 0.5],
      "center": [0.5, 0.5],
      "right": [1, 0.5],
      "bottom-left": [0, 1],
      "bottom": [0.5, 1],
      "bottom-right": [1, 1]
    };
    return fractions[position] || null;
  }

  function distance2d(first, second) {
    var dx = first[0] - second[0];
    var dy = first[1] - second[1];
    return Math.sqrt(dx * dx + dy * dy);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function copyPropertyValue(value) {
    var result = [];
    var index;

    if (!value || typeof value.length !== "number") return null;
    for (index = 0; index < value.length; index += 1) {
      result.push(Number(value[index]) || 0);
    }
    return result;
  }

  // AE's direct AVLayer transform properties are more stable than looking up
  // every property through the Transform Group (especially for text layers in
  // AE 2025). Keep the conversion in one place so alignment and anchor-point
  // operations use the same values.
  function readPropertyValue(property, fallback) {
    var value;
    try {
      if (property && property.value !== undefined) {
        value = property.value;
        if (value && typeof value.length === "number") return copyPropertyValue(value);
        if (typeof value === "number") return Number(value);
      }
    } catch (ignorePropertyValue) {}
    return fallback;
  }

  function readLayerBounds(layer, time) {
    var rect;
    var source;
    var width;
    var height;

    // Text and shape layers expose sourceRectAtTime().  Keep this as the
    // preferred path because it reflects the visible contents at the current
    // time, but do not make the whole tool fail when an AE layer type does not.
    try {
      if (layer && layer.sourceRectAtTime) {
        rect = layer.sourceRectAtTime(time, false);
        if (
          rect &&
          isFiniteNumber(Number(rect.left)) &&
          isFiniteNumber(Number(rect.top)) &&
          isFiniteNumber(Number(rect.width)) &&
          isFiniteNumber(Number(rect.height))
        ) {
          return {
            left: Number(rect.left),
            top: Number(rect.top),
            width: Number(rect.width),
            height: Number(rect.height)
          };
        }
      }
    } catch (ignoreSourceRect) {}

    // Solids, footage and some older AE layer types are more reliable through
    // their source dimensions.  This also gives null-like layers a usable
    // zero-size anchor instead of classifying them as unsupported.
    try {
      source = layer && layer.source;
      width = source && Number(source.width);
      height = source && Number(source.height);
      if (isFiniteNumber(width) && isFiniteNumber(height)) {
        return { left: 0, top: 0, width: width, height: height };
      }
    } catch (ignoreSource) {}

    try {
      width = Number(layer && layer.width);
      height = Number(layer && layer.height);
      if (isFiniteNumber(width) && isFiniteNumber(height)) {
        return { left: 0, top: 0, width: width, height: height };
      }
    } catch (ignoreLayerSize) {}

    // Adjustment/null and a few third-party layer types do not expose a source
    // rectangle or source dimensions, but they still have a valid Transform
    // group and can safely use their local origin as the anchor bounds.
    // Returning a zero-size rect keeps the anchor operation usable instead of
    // incorrectly classifying the layer as unsupported.
    if (layer && layer.property("ADBE Transform Group")) {
      return { left: 0, top: 0, width: 0, height: 0 };
    }

    return null;
  }

  function readPositionState(transform, layer) {
    var position = null;
    var xPosition;
    var yPosition;
    var zPosition;
    var value;

    // Prefer the direct AVLayer property. It works for text, shape, solid and
    // footage layers even when AE returns an incomplete Transform Group proxy.
    try { if (layer) position = layer.position; } catch (ignoreLayerPosition) {}
    if (!position && transform) {
      try { position = transform.property("ADBE Position"); } catch (ignoreTransformPosition) {}
    }
    if (!position) return null;
    if (!position.dimensionsSeparated) {
      value = readPropertyValue(position, null);
      if (!value) return null;
      return {
        property: position,
        separated: false,
        value: value
      };
    }

    if (transform) {
      try { xPosition = transform.property("ADBE Position_0"); } catch (ignoreXPosition) {}
      try { yPosition = transform.property("ADBE Position_1"); } catch (ignoreYPosition) {}
    }
    if (transform) {
      try { zPosition = transform.property("ADBE Position_2"); } catch (ignoreZPosition) {}
    }
    if (!xPosition || !yPosition) return null;

    return {
      property: position,
      separated: true,
      x: xPosition,
      y: yPosition,
      z: zPosition,
      value: [
        Number(readPropertyValue(xPosition, 0)) || 0,
        Number(readPropertyValue(yPosition, 0)) || 0,
        zPosition ? Number(readPropertyValue(zPosition, 0)) || 0 : 0
      ]
    };
  }

  function setPositionState(positionState, value) {
    if (!positionState.separated) {
      positionState.property.setValue(value);
      return;
    }

    positionState.x.setValue(value[0]);
    positionState.y.setValue(value[1]);
    if (positionState.z && value.length > 2) {
      positionState.z.setValue(value[2]);
    }
  }

  function applySimple2dCompensation(transform, positionState, targetAnchor, oldAnchor, oldPosition) {
    var scale;
    var rotation;
    var scaleX;
    var scaleY;
    var angle;
    var cosAngle;
    var sinAngle;
    var localX;
    var localY;
    var positionValue;

    scale = transform.property("ADBE Scale");
    rotation = transform.property("ADBE Rotate Z") || transform.property("ADBE Rotation");
    if (!scale || !rotation) return false;

    scale = scale.value;
    rotation = Number(rotation.value) || 0;
    scaleX = Number(scale[0]) / 100;
    scaleY = Number(scale[1]) / 100;
    angle = rotation * Math.PI / 180;
    cosAngle = Math.cos(angle);
    sinAngle = Math.sin(angle);
    localX = (targetAnchor[0] - oldAnchor[0]) * scaleX;
    localY = (targetAnchor[1] - oldAnchor[1]) * scaleY;
    positionValue = oldPosition.slice(0);
    positionValue[0] += localX * cosAngle - localY * sinAngle;
    positionValue[1] += localX * sinAngle + localY * cosAngle;
    setPositionState(positionState, positionValue);
    return true;
  }

  function compensateAnchorPoint(layer, positionName, time) {
    var fraction = anchorPositionFraction(positionName);
    var transform;
    var anchor;
    var position;
    var positionState;
    var rect;
    var probe;
    var before;
    var after;
    var oldAnchor;
    var targetAnchor;
    var oldPosition;
    var xProbe;
    var yProbe;
    var dxScreen;
    var dyScreen;
    var determinant;
    var deltaX;
    var deltaY;
    var xDerivative;
    var yDerivative;
    var xValue;
    var yValue;
    var zValue;

    // Do not rely on a strict AVLayer constructor check here.  In some AE ExtendScript
    // runtimes the constructor is not exposed consistently for shape layers,
    // even though they provide the full AVLayer transform API we need.
    if (!fraction || !layer || !layer.property) {
      return "unsupported-layer";
    }

    if (layer.locked) {
      return "locked-layer";
    }

    if (layer.matchName === "ADBE Camera Layer" || layer.matchName === "ADBE Light Layer") {
      return "unsupported-layer";
    }

    transform = layer.property("ADBE Transform Group");
    anchor = transform && transform.property("ADBE Anchor Point");
    if (!anchor) anchor = layer.anchorPoint;
    positionState = readPositionState(transform, layer);
    position = positionState && positionState.property;
    if (!transform || !anchor || !positionState || !position) {
      return "unsupported-layer";
    }

    if (anchor.expressionEnabled || position.expressionEnabled || anchor.numKeys > 0 || position.numKeys > 0) {
      return "expression-conflict";
    }

    try {
      rect = readLayerBounds(layer, time);
      if (!rect) {
        return "unsupported-layer";
      }
      oldAnchor = copyPropertyValue(anchor.value);
      oldPosition = positionState.value.slice(0);
      targetAnchor = [
        rect.left + rect.width * fraction[0],
        rect.top + rect.height * fraction[1]
      ];
      if (layer.threeDLayer) {
        targetAnchor.push(oldAnchor.length > 2 ? oldAnchor[2] : 0);
      }

      // 2D layers have a stable local transform path. Use it first so ordinary
      // text, shape, solid and footage layers do not depend on comp-space
      // probing (which can be unavailable for some AE layer types).
      if (!layer.threeDLayer) {
        anchor.setValue(targetAnchor);
        if (applySimple2dCompensation(
          transform,
          positionState,
          targetAnchor,
          oldAnchor,
          oldPosition
        )) {
          return "updated";
        }
        // A few layer types expose the anchor/position properties but omit
        // scale or rotation. The anchor change is still valid; only the
        // position-preserving compensation is unavailable.
        return "updated";
      }

      probe = [rect.left + rect.width * 0.5, rect.top + rect.height * 0.5];
      if (typeof layer.sourcePointToComp !== "function") {
        anchor.setValue(targetAnchor);
        return "updated";
      }
      before = layer.sourcePointToComp(probe);

      anchor.setValue(targetAnchor);
      after = layer.sourcePointToComp(probe);
      dxScreen = before[0] - after[0];
      dyScreen = before[1] - after[1];

      setPositionState(positionState, oldPosition);
      xValue = oldPosition.slice(0);
      xValue[0] += 1;
      setPositionState(positionState, xValue);
      xProbe = layer.sourcePointToComp(probe);

      setPositionState(positionState, oldPosition);
      yValue = oldPosition.slice(0);
      yValue[1] += 1;
      setPositionState(positionState, yValue);
      yProbe = layer.sourcePointToComp(probe);
      setPositionState(positionState, oldPosition);

      xDerivative = [xProbe[0] - after[0], xProbe[1] - after[1]];
      yDerivative = [yProbe[0] - after[0], yProbe[1] - after[1]];
      determinant = xDerivative[0] * yDerivative[1] - yDerivative[0] * xDerivative[1];

      if (Math.abs(determinant) < 0.000001) {
        anchor.setValue(targetAnchor);
        return "updated";
      }

      deltaX = (dxScreen * yDerivative[1] - yDerivative[0] * dyScreen) / determinant;
      deltaY = (xDerivative[0] * dyScreen - dxScreen * xDerivative[1]) / determinant;
      xValue = oldPosition.slice(0);
      xValue[0] += deltaX;
      xValue[1] += deltaY;
      if (layer.threeDLayer && oldPosition.length > 2) {
        zValue = oldPosition[2];
        xValue[2] = zValue;
      }
      setPositionState(positionState, xValue);

      if (distance2d(layer.sourcePointToComp(probe), before) > 0.25) {
        anchor.setValue(targetAnchor);
        return "updated";
      }
      return "updated";
    } catch (error) {
      try {
        if (targetAnchor && oldAnchor && oldPosition && !layer.threeDLayer) {
          anchor.setValue(targetAnchor);
          if (applySimple2dCompensation(
            transform,
            positionState,
            targetAnchor,
            oldAnchor,
            oldPosition
          )) {
            return "updated";
          }
        }
      } catch (fallbackError) {}
      try { anchor.setValue(oldAnchor); } catch (ignoreAnchor) {}
      try { setPositionState(positionState, oldPosition); } catch (ignorePosition) {}
      return "host-error";
    }
  }

  function setAnchorPoint(encodedPayload) {
    var payload;
    var fraction;
    var layers;
    var index;
    var result;
    var updatedLayers = 0;
    var threeDLayers = 0;
    var firstFailure = null;
    var time;

    try {
      payload = decodeSearchPayload(encodedPayload);
      fraction = payload && anchorPositionFraction(payload.position);
      if (!fraction) return JSON.stringify({ ok: false, reason: "host-error" });
      layers = selectedLayers();
      if (!layers || layers.length === 0) return JSON.stringify({ ok: false, reason: "no-selected-layer" });
      time = app.project.activeItem.time;
      app.beginUndoGroup("NYAWORKS Set Anchor Point");
      for (index = 0; index < layers.length; index += 1) {
        result = compensateAnchorPoint(layers[index], payload.position, time);
        if (result === "updated") {
          updatedLayers += 1;
          if (layers[index].threeDLayer) threeDLayers += 1;
        } else if (!firstFailure) {
          firstFailure = result;
        }
      }
      app.endUndoGroup();
      if (updatedLayers === 0) {
        return JSON.stringify({ ok: false, reason: firstFailure || "host-error" });
      }
      return JSON.stringify({
        ok: true,
        updatedLayers: updatedLayers,
        threeDLayers: threeDLayers
      });
    } catch (error) {
      try { app.endUndoGroup(); } catch (ignore) {}
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  function getActionContext() {
    try {
      var activeItem = app.project && app.project.activeItem;
      var layers = activeItem && activeItem instanceof CompItem
        ? activeItem.selectedLayers
        : [];
      return JSON.stringify({
        ok: true,
        activeComp: !!(activeItem && activeItem instanceof CompItem),
        selectedLayers: layers ? layers.length : 0,
        selectedKeys: 0
      });
    } catch (error) {
      return JSON.stringify({ ok: false, reason: "host-error" });
    }
  }

  function decodeLayerActionPayload(encodedPayload) {
    try {
      var payload = JSON.parse(decodeURIComponent(encodedPayload || ""));
      if (payload && typeof payload === "object") {
        payload.languageId = resolveLayerLanguage(payload.languageId);
      }
      return payload;
    } catch (error) {
      return null;
    }
  }

  function resolveLayerLanguage(languageId) {
    if (languageId === "zh-CN" || languageId === "zh-TW" ||
        languageId === "en" || languageId === "ja" || languageId === "ko") {
      return languageId;
    }
    return "zh-CN";
  }

  function getLayerDisplayName(objectId, languageId) {
    // ES3 runtime mirror of src/layers/layerDisplayNames.ts. Contract tests
    // compare every entry so the two runtime formats cannot silently diverge.
    var names = {
      text: { "zh-CN": "text", "zh-TW": "text", en: "text", ja: "text", ko: "text" },
      solid: { "zh-CN": "Nya 纯色", "zh-TW": "Nya 純色", en: "Nya Solid", ja: "Nya 平面", ko: "Nya 단색" },
      shape: { "zh-CN": "Nya 圆角矩形", "zh-TW": "Nya 圓角矩形", en: "Nya Rounded Rectangle", ja: "Nya 角丸長方形", ko: "Nya 둥근 사각형" },
      adjustment: { "zh-CN": "Nya 调整层", "zh-TW": "Nya 調整圖層", en: "Nya Adjustment", ja: "Nya 調整レイヤー", ko: "Nya 조정 레이어" },
      "null": { "zh-CN": "Nya 控制", "zh-TW": "Nya 控制", en: "Nya Control", ja: "Nya コントロール", ko: "Nya 컨트롤" },
      camera: { "zh-CN": "Nya 摄像机", "zh-TW": "Nya 攝影機", en: "Nya Camera", ja: "Nya カメラ", ko: "Nya 카메라" },
      cameraController: { "zh-CN": "Nya 摄像机控制", "zh-TW": "Nya 攝影機控制", en: "Nya Camera Control", ja: "Nya カメラコントロール", ko: "Nya 카메라 컨트롤" },
      light: { "zh-CN": "Nya 灯光", "zh-TW": "Nya 燈光", en: "Nya Light", ja: "Nya ライト", ko: "Nya 조명" },
      lightPoint: { "zh-CN": "Nya 点光", "zh-TW": "Nya 點光", en: "Nya Point Light", ja: "Nya ポイントライト", ko: "Nya 포인트 조명" },
      lightSpot: { "zh-CN": "Nya 聚光", "zh-TW": "Nya 聚光", en: "Nya Spot Light", ja: "Nya スポットライト", ko: "Nya 스포트 조명" },
      lightParallel: { "zh-CN": "Nya 平行光", "zh-TW": "Nya 平行光", en: "Nya Parallel Light", ja: "Nya 平行ライト", ko: "Nya 평행 조명" },
      lightAmbient: { "zh-CN": "Nya 环境光", "zh-TW": "Nya 環境光", en: "Nya Ambient Light", ja: "Nya アンビエントライト", ko: "Nya 주변광" },
      precompose: { "zh-CN": "Precomp", "zh-TW": "預合成", en: "Precomp", ja: "プリコンポーズ", ko: "사전 구성" },
      unprecompose: { "zh-CN": "解预合成", "zh-TW": "解預合成", en: "Unprecompose", ja: "プリコンポーズを解除", ko: "사전 구성 해제" }
    };
    if (!names.hasOwnProperty(objectId)) throw new Error("unknown-layer-object");
    return names[objectId][resolveLayerLanguage(languageId)];
  }

  function getLayerCreationContext() {
    var comp = app.project && app.project.activeItem;
    var selection;
    var start;
    var end;
    var insertionIndex = null;
    var insertionLayer = null;
    var index;
    var layer;

    if (!comp || !(comp instanceof CompItem)) return null;
    selection = comp.selectedLayers || [];
    start = Number(comp.displayStartTime) || 0;
    end = start + Number(comp.duration || 0);

    if (selection.length > 0) {
      start = Number(selection[0].inPoint);
      end = Number(selection[0].outPoint);
      insertionIndex = Number(selection[0].index);
      insertionLayer = selection[0];
      for (index = 1; index < selection.length; index += 1) {
        layer = selection[index];
        if (Number(layer.inPoint) < start) start = Number(layer.inPoint);
        if (Number(layer.outPoint) > end) end = Number(layer.outPoint);
        if (Number(layer.index) < insertionIndex) {
          insertionIndex = Number(layer.index);
          insertionLayer = layer;
        }
      }
    }

    return {
      comp: comp,
      selection: selection,
      start: start,
      end: end,
      insertionIndex: insertionIndex,
      insertionLayer: insertionLayer
    };
  }

  function applyLayerTiming(layer, context) {
    layer.startTime = context.start;
    layer.inPoint = context.start;
    layer.outPoint = context.end;
  }

  function placeLayerAboveSelection(layer, context) {
    var target = context.insertionLayer || null;
    if (target && typeof layer.moveBefore === "function") {
      layer.moveBefore(target);
    } else if (typeof layer.moveToBeginning === "function") {
      layer.moveToBeginning();
    }
  }

  function selectOnlyLayers(layers, comp) {
    var index;
    var current;
    for (index = 1; index <= comp.numLayers; index += 1) {
      try {
        current = comp.layer(index);
        if (current) current.selected = false;
      } catch (ignoreSelectionClear) {}
    }
    for (index = 0; index < layers.length; index += 1) {
      layers[index].selected = true;
    }
  }

  function layerTransformProperty(layer, matchName) {
    var transform = layer && layer.property("ADBE Transform Group");
    return transform && transform.property(matchName);
  }

  function setLayerCentered(layer, comp, anchor) {
    var anchorProperty = layerTransformProperty(layer, "ADBE Anchor Point");
    var positionProperty = layerTransformProperty(layer, "ADBE Position");
    if (anchorProperty) anchorProperty.setValue(anchor);
    if (positionProperty) positionProperty.setValue([comp.width / 2, comp.height / 2]);
  }

  function layerNameExists(comp, name, ignoredLayer) {
    var index;
    var layer;
    for (index = 1; index <= Number(comp && comp.numLayers || 0); index += 1) {
      layer = comp.layer(index);
      if (layer && layer !== ignoredLayer && String(layer.name || "") === name) return true;
    }
    try {
      for (index = 0; index < Number(comp.selectedLayers && comp.selectedLayers.length || 0); index += 1) {
        layer = comp.selectedLayers[index];
        if (layer && layer !== ignoredLayer && String(layer.name || "") === name) return true;
      }
    } catch (ignoreSelectedNameLookup) {}
    return false;
  }

  function uniqueLayerName(comp, baseName, ignoredLayer) {
    var candidate = baseName;
    var suffix = 2;
    while (layerNameExists(comp, candidate, ignoredLayer)) {
      candidate = baseName + " " + suffix;
      suffix += 1;
    }
    return candidate;
  }

  function creationPropertyValueAtTime(property, time) {
    if (!property) return null;
    return typeof property.valueAtTime === "function" && isFinite(time)
      ? property.valueAtTime(time, false) : property.value;
  }

  function cropHierarchyCompPoints(layer, points, time) {
    var mapped = points;
    var current = layer;
    var visited = [];
    var anchor;
    var position;
    var scale;
    var rotation;
    var radians;
    var cosine;
    var sine;
    var next;
    var index;
    var x;
    var y;
    try {
      while (current) {
        if (current.threeDLayer || selectionContainsLayer(visited, current)) return null;
        visited.push(current);
        anchor = creationPropertyValueAtTime(layerTransformProperty(current, "ADBE Anchor Point"), time);
        position = readNullAnchorPosition(current, time);
        scale = creationPropertyValueAtTime(layerTransformProperty(current, "ADBE Scale"), time);
        rotation = Number(creationPropertyValueAtTime(layerTransformProperty(current, "ADBE Rotate Z") ||
          layerTransformProperty(current, "ADBE Rotation"), time));
        if (!anchor || anchor.length < 2 || !position || !scale || scale.length < 2 || !isFinite(rotation) ||
            !isFinite(Number(anchor[0])) || !isFinite(Number(anchor[1])) ||
            !isFinite(Number(scale[0])) || !isFinite(Number(scale[1]))) return null;
        radians = rotation * Math.PI / 180;
        cosine = Math.cos(radians);
        sine = Math.sin(radians);
        next = [];
        // Keep the original corners through every ancestor. Bounding each
        // level first would enlarge rotated or non-uniformly scaled groups.
        for (index = 0; index < mapped.length; index += 1) {
          x = (Number(mapped[index][0]) - Number(anchor[0])) * Number(scale[0]) / 100;
          y = (Number(mapped[index][1]) - Number(anchor[1])) * Number(scale[1]) / 100;
          next.push([Number(position[0]) + x * cosine - y * sine,
            Number(position[1]) + x * sine + y * cosine]);
        }
        mapped = next;
        current = current.parent;
      }
    } catch (ignoreCropHierarchy) { return null; }
    return mapped;
  }

  function readCreationCompBounds(layer, time, local2dOnly) {
    var rect;
    var source;
    var transform;
    var anchorProperty;
    var positionProperty;
    var scaleProperty;
    var rotationProperty;
    var anchor;
    var position;
    var scale;
    var rotation;
    var points;
    var compPoints = [];
    var index;
    var localX;
    var localY;
    var radians;
    var cos;
    var sin;
    var x;
    var y;
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    try {
      if (layer.sourceRectAtTime) rect = layer.sourceRectAtTime(time, local2dOnly === true);
    } catch (ignoreCreationSourceRect) {}
    if (!rect) {
      source = layer.source;
      if (source && Number(source.width) >= 0 && Number(source.height) >= 0) {
        rect = { left: 0, top: 0, width: Number(source.width), height: Number(source.height) };
      } else if (Number(layer.width) >= 0 && Number(layer.height) >= 0) {
        rect = { left: 0, top: 0, width: Number(layer.width), height: Number(layer.height) };
      }
    }
    if (!rect) return null;
    points = [
      [Number(rect.left), Number(rect.top)],
      [Number(rect.left) + Number(rect.width), Number(rect.top)],
      [Number(rect.left) + Number(rect.width), Number(rect.top) + Number(rect.height)],
      [Number(rect.left), Number(rect.top) + Number(rect.height)]
    ];
    if (local2dOnly && layer.parent) {
      compPoints = cropHierarchyCompPoints(layer, points, time);
      if (!compPoints) return null;
    }
    try {
      if (!local2dOnly && typeof layer.sourcePointToComp === "function") {
        for (index = 0; index < points.length; index += 1) {
          compPoints.push(layer.sourcePointToComp(points[index]));
        }
      }
    } catch (ignoreCreationPointConversion) {
      compPoints = [];
    }
    if (compPoints.length === points.length) {
      for (index = 0; index < compPoints.length; index += 1) {
        if (!compPoints[index] || !isFinite(Number(compPoints[index][0])) || !isFinite(Number(compPoints[index][1]))) {
          compPoints = [];
          break;
        }
      }
    }
    if (compPoints.length !== points.length) {
      if (layer.parent || layer.threeDLayer) return null;
      transform = layer.property("ADBE Transform Group");
      anchorProperty = transform && transform.property("ADBE Anchor Point");
      positionProperty = transform && transform.property("ADBE Position");
      scaleProperty = transform && transform.property("ADBE Scale");
      rotationProperty = transform && (transform.property("ADBE Rotate Z") || transform.property("ADBE Rotation"));
      anchor = creationPropertyValueAtTime(anchorProperty, time);
      position = positionProperty && (positionProperty.dimensionsSeparated ? readNullAnchorPosition(layer, time) : creationPropertyValueAtTime(positionProperty, time));
      scale = creationPropertyValueAtTime(scaleProperty, time) || [100, 100];
      rotation = Number(creationPropertyValueAtTime(rotationProperty, time) || 0);
      if (!anchor || !position || anchor.length < 2 || position.length < 2) return null;
      radians = rotation * Math.PI / 180;
      cos = Math.cos(radians);
      sin = Math.sin(radians);
      for (index = 0; index < points.length; index += 1) {
        localX = (points[index][0] - Number(anchor[0])) * Number(scale[0]) / 100;
        localY = (points[index][1] - Number(anchor[1])) * Number(scale[1]) / 100;
        compPoints.push([
          Number(position[0]) + localX * cos - localY * sin,
          Number(position[1]) + localX * sin + localY * cos
        ]);
      }
    }
    for (index = 0; index < compPoints.length; index += 1) {
      if (!compPoints[index] || !isFinite(Number(compPoints[index][0])) || !isFinite(Number(compPoints[index][1]))) {
        return null;
      }
      x = Number(compPoints[index][0]);
      y = Number(compPoints[index][1]);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    return { left: minX, top: minY, right: maxX, bottom: maxY };
  }

  function selectionCompBounds(context, local2dOnly) {
    var result = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    var time = Number(context.comp.time);
    var index;
    var current;
    if (!context.selection.length) return null;
    if (!isFinite(time)) time = Number(context.start) || 0;
    for (index = 0; index < context.selection.length; index += 1) {
      current = readCreationCompBounds(context.selection[index], time, local2dOnly);
      if (!current) return null;
      result.left = Math.min(result.left, current.left);
      result.top = Math.min(result.top, current.top);
      result.right = Math.max(result.right, current.right);
      result.bottom = Math.max(result.bottom, current.bottom);
    }
    return result;
  }

  function selectionAnimationBounds(context) {
    var result = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    var frameDuration = Number(context.comp.frameDuration) || 1 / 30;
    var frameOrigin = Number(context.comp.displayStartTime) || 0;
    var index;
    var frame;
    var time;
    var start;
    var end;
    var layer;
    var current;
    var samples = 0;
    function includeAt(sampleTime) {
      // Bound work on the CEP/AE UI thread; never silently under-sample a long
      // animation and claim a crop that will clip unexamined frames.
      samples += 1;
      if (samples > 24000) return false;
      current = readCreationCompBounds(layer, sampleTime, true);
      if (!current) return false;
      result.left = Math.min(result.left, current.left);
      result.top = Math.min(result.top, current.top);
      result.right = Math.max(result.right, current.right);
      result.bottom = Math.max(result.bottom, current.bottom);
      return true;
    }
    for (index = 0; index < context.selection.length; index += 1) {
      layer = context.selection[index];
      // Nulls still move with the group; their editor handles are not content.
      if (layer.nullLayer) continue;
      start = Math.max(Number(context.start), Number(layer.inPoint));
      end = Math.min(Number(context.end), Number(layer.outPoint));
      if (!isFinite(start) || !isFinite(end) || end <= start) return null;
      if (!includeAt(start) || !includeAt(Math.max(start, end - 0.000001))) return null;
      frame = Math.ceil((start - frameOrigin) / frameDuration);
      for (time = frameOrigin + frame * frameDuration; time < end; frame += 1, time = frameOrigin + frame * frameDuration) {
        if (!includeAt(time)) return null;
      }
    }
    if (!isFinite(result.left) || !isFinite(result.top) || !isFinite(result.right) || !isFinite(result.bottom) ||
        Math.ceil(result.right) - Math.floor(result.left) > 30000 ||
        Math.ceil(result.bottom) - Math.floor(result.top) > 30000) return null;
    return result;
  }

  function findLocalizedMenuCommand(candidates) {
    var index;
    var commandId;
    if (!app || typeof app.findMenuCommandId !== "function") return 0;
    for (index = 0; index < candidates.length; index += 1) {
      try {
        commandId = Number(app.findMenuCommandId(candidates[index])) || 0;
        if (commandId > 0) return commandId;
      } catch (ignoreMenuLookup) {}
    }
    return 0;
  }

  function executeMenuCommand(commandId) {
    if (!commandId || !app || typeof app.executeCommand !== "function") return false;
    try {
      app.executeCommand(commandId);
      return true;
    } catch (ignoreMenuExecution) {
      return false;
    }
  }

  function finishCreatedLayer(layer, context) {
    applyLayerTiming(layer, context);
    placeLayerAboveSelection(layer, context);
    selectOnlyLayers([layer], context.comp);
    return {
      ok: true,
      createdLayers: 1,
      updatedLayers: 0,
      createdItems: 0
    };
  }

  function getTextDocumentProperty(layer) {
    var textGroup = layer && layer.property("ADBE Text Properties");
    return textGroup && textGroup.property("ADBE Text Document");
  }

  function getTextDocumentAtTime(textDocumentProperty, time) {
    if (!textDocumentProperty) return null;
    if (Number(textDocumentProperty.numKeys || 0) > 0 && textDocumentProperty.valueAtTime) {
      return textDocumentProperty.valueAtTime(time, false);
    }
    return textDocumentProperty.value;
  }

  function updateTextLayerContent(layer, text, time) {
    var textDocumentProperty = getTextDocumentProperty(layer);
    var textDocument = getTextDocumentAtTime(textDocumentProperty, time);
    if (!textDocumentProperty || !textDocument) {
      throw new Error("not-a-text-layer");
    }
    textDocument.text = text;
    if (Number(textDocumentProperty.numKeys || 0) > 0) {
      textDocumentProperty.setValueAtTime(time, textDocument);
    } else {
      textDocumentProperty.setValue(textDocument);
    }
  }

  function createTextLayer(context, text) {
    var comp = context.comp;
    var layer;
    // 文字层只保留一个稳定入口；不主动设置字体，让 AE 沿用当前“最近使用字体”。
    // 旧版本传入 ctrl 时也回退到同一个点文字行为，避免历史布局产生另一套逻辑。
    layer = comp.layers.addText(text);
    var rect = layer.sourceRectAtTime(context.start, false);
    setLayerCentered(layer, comp, [
      Number(rect.left) + Number(rect.width) / 2,
      Number(rect.top) + Number(rect.height) / 2
    ]);
    return finishCreatedLayer(layer, context);
  }

  function readSelectedTextLayer() {
    var comp = app.project ? app.project.activeItem : null;
    var selection;
    var layer;
    var textDocumentProperty;
    var textDocument;
    var token;
    if (!comp || !(comp instanceof CompItem)) {
      return JSON.stringify({ ok: false, reason: "no-active-comp" });
    }
    selection = comp.selectedLayers || [];
    if (selection.length !== 1) {
      return JSON.stringify({ ok: false, reason: "invalid-selection" });
    }
    layer = selection[0];
    textDocumentProperty = getTextDocumentProperty(layer);
    textDocument = getTextDocumentAtTime(textDocumentProperty, Number(comp.time || 0));
    if (!textDocument) {
      return JSON.stringify({ ok: false, reason: "unsupported-layer-type" });
    }
    token = "nya-text-" + String(new Date().getTime()) + "-" + String(Math.random());
    $.global.NYAWORKS_TEXT_LAYER_EDITOR_TARGET = {
      token: token,
      comp: comp,
      layer: layer
    };
    return JSON.stringify({
      ok: true,
      text: String(textDocument.text),
      layerName: String(layer.name || ""),
      targetId: token
    });
  }

  function applyTextLayerEdit(encodedPayload) {
    var payload = decodeLayerActionPayload(encodedPayload);
    var target = $.global.NYAWORKS_TEXT_LAYER_EDITOR_TARGET;
    var activeComp = app.project ? app.project.activeItem : null;
    var resolvedLayer;
    var undoStarted = false;
    if (!payload || typeof payload.targetId !== "string" || typeof payload.text !== "string") {
      return JSON.stringify({ ok: false, reason: "host-error", detail: "invalid-payload" });
    }
    if (!target || target.token !== payload.targetId || activeComp !== target.comp) {
      return JSON.stringify({ ok: false, reason: "invalid-target" });
    }
    try {
      resolvedLayer = target.comp.layer(target.layer.index);
      if (resolvedLayer !== target.layer || !getTextDocumentProperty(target.layer)) {
        return JSON.stringify({ ok: false, reason: "invalid-target" });
      }
      app.beginUndoGroup("NYAWORKS Apply Text");
      undoStarted = true;
      updateTextLayerContent(target.layer, payload.text, Number(target.comp.time || 0));
      return JSON.stringify({ ok: true, createdLayers: 0, updatedLayers: 1 });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "invalid-target",
        detail: error && error.toString ? error.toString() : "target-unavailable"
      });
    } finally {
      if (undoStarted) app.endUndoGroup();
    }
  }

  function createTextLayerFromEditor(encodedPayload) {
    var payload = decodeLayerActionPayload(encodedPayload);
    var context;
    var result;
    var undoStarted = false;
    if (!payload || typeof payload.text !== "string") {
      return JSON.stringify({ ok: false, reason: "host-error", detail: "invalid-payload" });
    }
    if (!payload.text.length) {
      return JSON.stringify({ ok: false, reason: "empty-text" });
    }
    context = getLayerCreationContext();
    if (!context) {
      return JSON.stringify({ ok: false, reason: "no-active-comp" });
    }
    try {
      app.beginUndoGroup("NYAWORKS Create Text");
      undoStarted = true;
      result = createTextLayer(context, payload.text);
      return JSON.stringify(result);
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "create-text-failed"
      });
    } finally {
      if (undoStarted) app.endUndoGroup();
    }
  }

  function createSolidLayer(context, modifier) {
    var comp = context.comp;
    var width;
    var height;
    // 纯色层不再承载修饰键扩展：始终创建 AE 原生黑色全合成 Solid，
    // 颜色直接由效果控件中的 Fill 效果控制，避免额外的“颜色控制”重复入口。
    width = comp.width;
    height = comp.height;
    var layer = comp.layers.addSolid(
      [0, 0, 0],
      uniqueLayerName(comp, getLayerDisplayName("solid", context.languageId), null),
      width,
      height,
      comp.pixelAspect,
      comp.duration
    );
    var effects = layer.property("ADBE Effect Parade");
    var fill = effects && effects.addProperty("ADBE Fill");
    var color = fill && fill.property("ADBE Fill-0002");
    if (color) {
      color.setValue([0, 0, 0]);
    }
    return finishCreatedLayer(layer, context);
  }

  function addLayerControl(layer, matchName, name, value) {
    var effects = layer.property("ADBE Effect Parade");
    var control;
    var property;
    if (!effects || typeof effects.addProperty !== "function") return null;
    try {
      control = effects.addProperty(matchName);
    } catch (ignoreControlCreation) {
      return null;
    }
    if (!control) return null;
    control.name = name;
    property = control.property(1);
    if (property && typeof property.setValue === "function" && typeof value !== "undefined") {
      try {
        property.setValue(value);
      } catch (ignoreControlValue) {
        // Layer Control 的“无目标”在不同 AE 版本中可能不接受数值 0。
        // 控件本身仍然保留，让用户可以在效果控件中手动指定目标图层。
      }
    }
    return property;
  }

  function setShapeExpression(property, expression) {
    if (!property) return false;
    property.expression = expression;
    property.expressionEnabled = true;
    return true;
  }

  function addShapeFill(contents) {
    var fill = contents.addProperty("ADBE Vector Graphic - Fill");
    var color = fill && fill.property("ADBE Vector Fill Color");
    if (color) color.setValue([1, 1, 1]);
  }

  var lastShapePseudoTrace = null;

  function getLastShapePseudoTrace() {
    return JSON.stringify(lastShapePseudoTrace);
  }

  function captureShapePseudoEffect(stage, effect) {
    if (!lastShapePseudoTrace) return;
    var row = { stage: stage, parameters: [] };
    try {
      row.name = effect.name;
      row.matchName = effect.matchName;
      row.index = effect.propertyIndex;
      row.count = effect.numProperties;
      for (var index = 1; index <= effect.numProperties; index += 1) {
        var parameter = effect.property(index);
        var item = { index: index, name: parameter.name, matchName: parameter.matchName };
        try { item.valueType = String(parameter.propertyValueType); } catch (ignoreType) {}
        try { item.value = parameter.value; } catch (error) { item.valueError = String(error); }
        row.parameters.push(item);
      }
    } catch (error) { row.error = String(error); }
    lastShapePseudoTrace.snapshots.push(row);
  }

  function writeShapePseudoTrace(error) {
    if (!lastShapePseudoTrace) return null;
    lastShapePseudoTrace.error = String(error);
    // Diagnostic output only. Never save, close or replace the user's project.
    try {
      var folder = new Folder(Folder.userData.fsName + "/NYAWORKS");
      if (!folder.exists && !folder.create()) return null;
      var file = new File(folder.fsName + "/shape-pseudo-trace.json");
      file.encoding = "UTF-8";
      if (!file.open("w")) return null;
      try { file.write(getLastShapePseudoTrace()); } finally { file.close(); }
      return file.fsName;
    } catch (ignoreDiagnosticWrite) { return null; }
  }

  function getPseudoEffectTemplateContract(templateId) {
    var parts = typeof templateId === "string" ? templateId.split("/") : [];
    if (parts.length !== 3 ||
        !pseudoEffectArrayContains(["zh-CN", "en", "zh-TW", "ja", "ko"], parts[2])) {
      throw new Error("pseudo-template-not-allowed");
    }
    if (parts[0] === "camera.rig") {
      return getCameraPseudoEffectTemplateContract(templateId, parts);
    }
    // The Chinese whitelist owns the frozen shape/version/parameter contract.
    // New locales acquire independent identities without replacing that baseline.
    var contract = getChinesePseudoEffectTemplateContract(parts[0] + "/" + parts[1] + "/zh-CN");
    var names = {
      "shape.roundedRectangle": { "zh-CN": "Nya 圆角矩形", en: "Nya Rounded Rectangle", "zh-TW": "Nya 圓角矩形", ja: "Nya 角丸長方形", ko: "Nya 둥근 사각형" },
      "shape.circle": { "zh-CN": "Nya 圆", en: "Nya Circle", "zh-TW": "Nya 圓", ja: "Nya 円", ko: "Nya 원" },
      "shape.triangle": { "zh-CN": "Nya 三角形", en: "Nya Triangle", "zh-TW": "Nya 三角形", ja: "Nya 三角形", ko: "Nya 삼각형" },
      "shape.star": { "zh-CN": "Nya 星形", en: "Nya Star", "zh-TW": "Nya 星形", ja: "Nya 星形", ko: "Nya 별" }
    };
    contract.templateId = templateId;
    contract.effectId = parts[0];
    contract.schemaVersion = Number(parts[1].substring(1));
    contract.locale = parts[2];
    contract.layerDisplayName = names[parts[0]][parts[2]];
    contract.usesEnglishControls = parts[2] === "ja" || parts[2] === "ko";
    if (parts[2] === "en" || contract.usesEnglishControls) {
      contract.file = "en/" + contract.file.replace(/-zh-CN\.ffx$/, ".ffx");
      // r2 avoids the already loaded candidate definition with mixed labels.
      contract.matchName = contract.matchName.replace(/zhCN$/, "en_r2");
    } else if (parts[2] === "zh-TW") {
      contract.file = "zh-TW/" + contract.file.replace(/-zh-CN\.ffx$/, ".ffx");
      contract.matchName = contract.matchName.replace(/zhCN$/, "zhTW");
    }
    return contract;
  }

  function getCameraPseudoEffectTemplateContract(templateId, parts) {
    var locale = parts[2];
    var identities = {
      "zh-CN": { file: "camera-zh-CN.ffx", suffix: "zhCN_r2", name: "Nya 摄像机控制" },
      "zh-TW": { file: "zh-TW/camera.ffx", suffix: "zhTW_r2", name: "Nya 攝影機控制" },
      en: { file: "en/camera.ffx", suffix: "en_r2", name: "Nya Camera Control" },
      ja: { file: "ja/camera.ffx", suffix: "ja_r3", name: "Nya カメラコントロール" },
      ko: { file: "en/camera.ffx", suffix: "en_r2", name: "Nya 카메라 컨트롤" }
    };
    var identity = identities[locale];
    if (parts[1] !== "v3" || !identity) throw new Error("pseudo-template-not-allowed");
    return {
      templateId: templateId, effectId: "camera.rig", schemaVersion: 3, locale: locale,
      file: identity.file, matchName: "Pseudo/NYA_Camera_v3_" + identity.suffix,
      layerDisplayName: identity.name,
      usesEnglishControls: locale === "ko",
      marker: { index: 27, name: "__NYA_CAMERA_V3__" },
      parameterIds: [
        "target.layer", "position.x", "position.y", "position.z",
        "rotation.x", "rotation.y", "rotation.z", "motion.enabled", "motion.speed",
        "lens.focalLength", "lens.depthOfField", "focus.auto", "focus.distance",
        "shake.strength", "shake.frequency"
      ],
      parameterIndexes: {
        "target.layer": 2, "position.x": 5, "position.y": 6, "position.z": 7,
        "rotation.x": 8, "rotation.y": 9, "rotation.z": 10,
        "motion.enabled": 13, "motion.speed": 14, "lens.focalLength": 17,
        "lens.depthOfField": 18, "focus.auto": 21, "focus.distance": 22,
        "shake.strength": 25, "shake.frequency": 26
      }
    };
  }

  function getChinesePseudoEffectTemplateContract(templateId) {
    if (templateId === "shape.star/v2/zh-CN") {
      return {
        templateId: templateId,
        file: "star-zh-CN.ffx",
        matchName: "Pseudo/NYA_Star_v2_zhCN",
        marker: { index: 13, name: "__NYA_STAR_V2__" },
        parameterIds: [
          "points", "outerRadius", "innerRadius", "rotation", "outerRoundness", "innerRoundness",
          "fillEnabled", "fillColor", "strokeEnabled", "strokeColor", "strokeWidth"
        ],
        parameterIndexes: {
          points: 1, outerRadius: 2, innerRadius: 3, rotation: 4, outerRoundness: 5, innerRoundness: 6,
          fillEnabled: 8, fillColor: 9, strokeEnabled: 10, strokeColor: 11, strokeWidth: 12
        }
      };
    }
    if (templateId === "shape.triangle/v1/zh-CN") {
      return {
        templateId: templateId,
        file: "triangle-zh-CN.ffx",
        matchName: "Pseudo/NYA_Triangle_v1_zhCN",
        marker: { index: 11, name: "__NYA_TRIANGLE_V1__" },
        parameterIds: [
          "points", "rotation", "outerRadius", "outerRoundness",
          "fillEnabled", "fillColor", "strokeEnabled", "strokeColor", "strokeWidth"
        ],
        parameterIndexes: {
          points: 1, rotation: 2, outerRadius: 3, outerRoundness: 4,
          fillEnabled: 6, fillColor: 7, strokeEnabled: 8, strokeColor: 9, strokeWidth: 10
        }
      };
    }
    if (templateId === "shape.circle/v3/zh-CN") {
      return {
        templateId: templateId,
        file: "circle-zh-CN.ffx",
        matchName: "Pseudo/NYA_Circle_v3_zhCN",
        marker: { index: 8, name: "__NYA_CIRCLE_V3__" },
        parameterIds: [
          "radius", "fillEnabled", "fillColor",
          "strokeEnabled", "strokeColor", "strokeWidth"
        ],
        parameterIndexes: {
          radius: 1, fillEnabled: 3, fillColor: 4,
          strokeEnabled: 5, strokeColor: 6, strokeWidth: 7
        }
      };
    }
    if (templateId !== "shape.roundedRectangle/v7/zh-CN") {
      throw new Error("pseudo-template-not-allowed");
    }
    return {
      templateId: templateId,
      file: "rounded-rectangle-zh-CN.ffx",
      matchName: "Pseudo/NYA_RRect_v7_zhCN",
      marker: {
        index: 17,
        name: "__NYA_RRECT_V7__"
      },
      parameterIds: [
        "width", "height", "radius", "separate",
        "topLeftPercent", "topRightPercent", "bottomRightPercent", "bottomLeftPercent",
        "fillEnabled", "fillColor", "strokeEnabled", "strokeColor", "strokeWidth"
      ],
      parameterIndexes: {
        width: 1, height: 2, radius: 3, separate: 4,
        topLeftPercent: 6, topRightPercent: 7,
        bottomRightPercent: 8, bottomLeftPercent: 9,
        fillEnabled: 12, fillColor: 13,
        strokeEnabled: 14, strokeColor: 15, strokeWidth: 16
      }
    };
  }

  function pseudoEffectArrayContains(values, expected) {
    for (var index = 0; index < values.length; index += 1) {
      if (values[index] === expected) return true;
    }
    return false;
  }

  function validatePseudoEffectDefinition(definition, contract) {
    var mapping = definition && definition.parameters;
    var usedIndexes = {};
    var parameterId;
    var parameterIndex;
    var index;
    var count = 0;
    if (!definition || definition.file !== contract.file ||
        definition.matchName !== contract.matchName ||
        !definition.marker ||
        definition.marker.index !== contract.marker.index ||
        definition.marker.name !== contract.marker.name ||
        !mapping ||
        contract.file.indexOf("..") !== -1 ||
        contract.file.indexOf("\\") !== -1 ||
        contract.file.indexOf(":") !== -1) {
      throw new Error("pseudo-template-invalid");
    }
    if ((contract.effectId === "camera.rig" || contract.locale !== "zh-CN") &&
        (definition.effectId !== contract.effectId ||
         definition.schemaVersion !== contract.schemaVersion ||
         definition.locale !== contract.locale ||
         definition.displayName !== contract.layerDisplayName ||
         !definition.validation ||
         !pseudoEffectArrayContains(["candidate", "ready"], definition.validation.status))) {
      throw new Error("pseudo-template-invalid");
    }
    if (contract.usesEnglishControls &&
        (definition.controlLocale !== "en" ||
         definition.sourceTemplateId !== contract.templateId.replace(/\/(ja|ko)$/, "/en"))) {
      throw new Error("pseudo-template-invalid");
    }
    for (index = 0; index < contract.parameterIds.length; index += 1) {
      parameterId = contract.parameterIds[index];
      parameterIndex = mapping[parameterId];
      if (typeof parameterIndex !== "number" || parameterIndex <= 0 ||
          parameterIndex !== contract.parameterIndexes[parameterId] ||
          Math.floor(parameterIndex) !== parameterIndex || usedIndexes[parameterIndex]) {
        throw new Error("pseudo-template-invalid");
      }
      usedIndexes[parameterIndex] = true;
    }
    for (parameterId in mapping) {
      if (mapping.hasOwnProperty(parameterId)) {
        count += 1;
        if (!pseudoEffectArrayContains(contract.parameterIds, parameterId)) {
          throw new Error("pseudo-template-invalid");
        }
      }
    }
    if (count !== contract.parameterIds.length) {
      throw new Error("pseudo-template-invalid");
    }
    return definition;
  }

  function preflightPseudoEffectTemplate(extensionRoot, templateId) {
    var contract = getPseudoEffectTemplateContract(templateId);
    if (typeof extensionRoot !== "string") {
      throw new Error("pseudo-extension-root-unavailable");
    }
    var driveLetter = extensionRoot.charAt(0).toUpperCase();
    var driveRoot = driveLetter >= "A" && driveLetter <= "Z" &&
      extensionRoot.charAt(1) === ":" &&
      (extensionRoot.charAt(2) === "/" || extensionRoot.charAt(2) === "\\");
    if (!driveRoot && extensionRoot.charAt(0) !== "/") {
      throw new Error("pseudo-extension-root-unavailable");
    }
    while (extensionRoot.length > 1 &&
           (extensionRoot.charAt(extensionRoot.length - 1) === "/" ||
            extensionRoot.charAt(extensionRoot.length - 1) === "\\")) {
      extensionRoot = extensionRoot.substring(0, extensionRoot.length - 1);
    }
    var root = extensionRoot + "/host/pseudo-effects/";
    var catalogFile = new File(root + "catalog.json");
    var template;
    var catalog;
    var file;
    if (!catalogFile.exists) {
      if (contract.locale !== "zh-CN") throw new Error("pseudo-template-locale-unavailable: " + contract.locale);
      throw new Error("pseudo-catalog-missing: " + catalogFile.fsName);
    }
    catalogFile.encoding = "UTF-8";
    if (!catalogFile.open("r")) {
      throw new Error(
        "pseudo-catalog-unreadable: " + catalogFile.fsName +
        " (" + (catalogFile.error || "unknown") + ")"
      );
    }
    try {
      try {
        catalog = JSON.parse(catalogFile.read());
      } catch (catalogError) {
        throw new Error("pseudo-catalog-invalid");
      }
    } finally {
      catalogFile.close();
    }
    template = catalog.templates && catalog.templates[templateId];
    if (!template && contract.locale !== "zh-CN") {
      throw new Error("pseudo-template-locale-unavailable: " + contract.locale);
    }
    validatePseudoEffectDefinition(template, contract);
    file = new File(root + contract.file);
    if (!file.exists) {
      if (contract.locale !== "zh-CN") throw new Error("pseudo-template-locale-unavailable: " + contract.locale);
      throw new Error("pseudo-template-missing");
    }
    return {
      file: file,
      definition: template,
      contract: contract,
      templateId: templateId
    };
  }

  function validatePseudoEffectInstance(effect, template) {
    var definition = template.definition;
    var contract = template.contract;
    var mapping = definition.parameters;
    var marker = effect && effect.property(contract.marker.index);
    var parameterId;
    var parameterIndex;
    var parameter;
    var index;
    if (!effect || effect.matchName !== contract.matchName ||
        !marker || marker.name !== contract.marker.name) {
      throw new Error("pseudo-effect-signature-mismatch");
    }
    for (index = 0; index < contract.parameterIds.length; index += 1) {
      parameterId = contract.parameterIds[index];
      parameterIndex = mapping[parameterId];
      parameter = effect.property(parameterIndex);
      if (!parameter || parameter.matchName !==
          contract.matchName + "-" + ("000" + parameterIndex).slice(-4)) {
        throw new Error("pseudo-parameter-mismatch-" + parameterId);
      }
      if (contract.effectId === "camera.rig" &&
          String(parameter.propertyValueType) !== (parameterId === "target.layer" ? "6421" : "6417")) {
        throw new Error("pseudo-parameter-type-mismatch-" + parameterId);
      }
    }
    return effect;
  }

  function findExistingPseudoEffect(effects, template) {
    var contract = template.contract;
    var candidate = null;
    var effect;
    var marker;
    var index;
    if (!effects) throw new Error("pseudo-effects-unavailable");
    for (index = 1; index <= effects.numProperties; index += 1) {
      effect = effects.property(index);
      marker = null;
      try {
        marker = effect && effect.property && effect.property(contract.marker.index);
      } catch (ignoreMarkerProbe) {}
      if (effect && (effect.matchName === contract.matchName ||
          (marker && marker.name === contract.marker.name))) {
        if (candidate) throw new Error("pseudo-effect-ambiguous");
        candidate = effect;
      }
    }
    return candidate ? validatePseudoEffectInstance(candidate, template) : null;
  }

  function cleanupAddedPseudoEffects(layer, previousCount) {
    var effects = layer && layer.property("ADBE Effect Parade");
    var effect;
    if (!effects) throw new Error("pseudo-effect-cleanup-failed");
    while (effects.numProperties > previousCount) {
      effect = effects.property(effects.numProperties);
      if (!effect || typeof effect.remove !== "function") {
        throw new Error("pseudo-effect-cleanup-failed");
      }
      effect.remove();
    }
  }

  function applyPseudoEffectTemplate(layer, context, template, isolateCurrentSelection) {
    var selected = context.selection || [];
    // The camera creates two layers before applying its preset. Recheck the live
    // selection there; existing shape creation keeps its established behavior.
    var selectedAtApply = isolateCurrentSelection ? context.comp.selectedLayers || [] : [];
    var selectedProperties = context.comp.selectedProperties || [];
    var effects = layer.property("ADBE Effect Parade");
    var before = effects ? effects.numProperties : -1;
    var effect;
    var existing;
    var index;
    if (before < 0) throw new Error("pseudo-effects-unavailable");
    existing = findExistingPseudoEffect(effects, template);
    if (existing) {
      captureShapePseudoEffect("existing-validated", existing);
      return existing;
    }
    try {
      try {
        for (index = 0; index < selectedAtApply.length; index += 1) selectedAtApply[index].selected = false;
        for (index = 0; index < selected.length; index += 1) selected[index].selected = false;
        for (index = 0; index < selectedProperties.length; index += 1) {
          selectedProperties[index].selected = false;
        }
        layer.selected = true;
        if (isolateCurrentSelection) {
          var activeSelection = context.comp.selectedLayers || [];
          if (activeSelection.length !== 1 || Number(activeSelection[0].index) !== Number(layer.index)) {
            throw new Error("pseudo-selection-isolation-failed");
          }
        }
        layer.applyPreset(template.file);
      } finally {
        try { layer.selected = false; } catch (ignoreTargetSelectionRestore) {}
        for (index = 0; index < selected.length; index += 1) {
          try { selected[index].selected = true; } catch (ignoreLayerSelectionRestore) {}
        }
        for (index = 0; index < selectedProperties.length; index += 1) {
          try { selectedProperties[index].selected = true; } catch (ignorePropertySelectionRestore) {}
        }
      }
      effects = layer.property("ADBE Effect Parade");
      if (!effects || effects.numProperties !== before + 1) {
        throw new Error("pseudo-effect-count-mismatch");
      }
      effect = effects.property(before + 1);
      captureShapePseudoEffect("after-apply-before-validation", effect);
      validatePseudoEffectInstance(effect, template);
      if (template.contract.usesEnglishControls) {
        // Only this newly added instance is renamed; cached definitions and
        // existing effects are never changed. Expressions read the actual name.
        effect.name = template.contract.layerDisplayName;
        if (effect.name !== template.contract.layerDisplayName) throw new Error("pseudo-effect-name-mismatch");
      }
      captureShapePseudoEffect("after-validation", effect);
      return effect;
    } catch (error) {
      try {
        cleanupAddedPseudoEffects(layer, before);
      } catch (cleanupError) {
        throw new Error("pseudo-effect-cleanup-failed: " + error.message);
      }
      throw error;
    }
  }

  function describePseudoParameter(effect, index) {
    var parameter;
    var value;
    var valueType;
    var name;
    try {
      parameter = effect.property(index);
      if (!parameter) return "p" + index + "=<missing>";
      name = String(parameter.name);
      valueType = String(parameter.propertyValueType);
      try {
        value = parameter.value;
        return "p" + index + "=" + name + "/" + valueType + "/" +
          typeof value + "/" + String(value);
      } catch (valueError) {
        return "p" + index + "=" + name + "/" + valueType + "/unreadable";
      }
    } catch (parameterError) {
      return "p" + index + "=<unreadable>";
    }
  }

  function createRoundedRectangleShape(layer, contents, context, template) {
    if (!template || template.contract.effectId !== "shape.roundedRectangle" || template.contract.schemaVersion !== 7) {
      throw new Error("pseudo-template-shape-mismatch: rounded-rectangle");
    }
    var path = contents.addProperty("ADBE Vector Shape - Group");
    var pathProperty = path.property("ADBE Vector Shape");
    var pseudoEffect;
    var effectReference;
    var fill;
    var fillIndex;
    var fillColor;
    var fillOpacity;
    var stroke;
    var strokeIndex;
    var strokeColor;
    var strokeOpacity;
    var strokeWidth;
    path.name = template.contract.layerDisplayName;
    pseudoEffect = applyPseudoEffectTemplate(layer, context, template);
    captureShapePseudoEffect("before-path-expression", pseudoEffect);
    effectReference = "effect(" + JSON.stringify(pseudoEffect.name) + ")";
    if (lastShapePseudoTrace) lastShapePseudoTrace.effectReference = effectReference;
    setShapeExpression(pathProperty, [
      'w=Math.max(0,' + effectReference + '(1));',
      'h=Math.max(0,' + effectReference + '(2));',
      'round=Math.max(0,' + effectReference + '(3));',
      'separate=' + effectReference + '(4)>0;',
      'limit=Math.min(w,h)/2;',
      'tl=Math.min(limit,Math.max(0,separate?' + effectReference + '(6):round)*limit/100);',
      'tr=Math.min(limit,Math.max(0,separate?' + effectReference + '(7):round)*limit/100);',
      'br=Math.min(limit,Math.max(0,separate?' + effectReference + '(8):round)*limit/100);',
      'bl=Math.min(limit,Math.max(0,separate?' + effectReference + '(9):round)*limit/100);',
      'hw=w/2;hh=h/2;k=0.5522847498;',
      'points=[[-hw+tl,-hh],[hw-tr,-hh],[hw,-hh+tr],[hw,hh-br],[hw-br,hh],[-hw+bl,hh],[-hw,hh-bl],[-hw,-hh+tl]];',
      'ins=[[-k*tl,0],[0,0],[0,-k*tr],[0,0],[k*br,0],[0,0],[0,k*bl],[0,0]];',
      'outs=[[0,0],[k*tr,0],[0,0],[0,k*br],[0,0],[-k*bl,0],[0,0],[0,-k*tl]];',
      'createPath(points,ins,outs,true);'
    ].join("\n"));
    if (pathProperty.expressionError) {
      if (lastShapePseudoTrace) {
        lastShapePseudoTrace.expression = pathProperty.expression;
        lastShapePseudoTrace.expressionError = pathProperty.expressionError;
      }
      captureShapePseudoEffect("after-path-expression-error", pseudoEffect);
      throw new Error(
        "pseudo-expression-invalid:path: " +
        describePseudoParameter(pseudoEffect, 2) + "; " +
        describePseudoParameter(pseudoEffect, 1) + "; effect=" + pseudoEffect.name + "; " +
        pathProperty.expressionError
      );
    }

    fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fillIndex = fill && fill.propertyIndex;
    stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
    strokeIndex = stroke && stroke.propertyIndex;
    // Adding a property to an AE indexed group invalidates previously held
    // Property references, so reacquire both operators after all additions.
    fill = fillIndex ? contents.property(fillIndex) : null;
    stroke = strokeIndex ? contents.property(strokeIndex) : null;
    fillColor = fill && fill.property("ADBE Vector Fill Color");
    fillOpacity = fill && fill.property("ADBE Vector Fill Opacity");
    strokeColor = stroke && stroke.property("ADBE Vector Stroke Color");
    strokeOpacity = stroke && stroke.property("ADBE Vector Stroke Opacity");
    strokeWidth = stroke && stroke.property("ADBE Vector Stroke Width");
    if (!fillColor || !fillOpacity || !strokeColor || !strokeOpacity || !strokeWidth) {
      throw new Error("pseudo-style-properties-unavailable");
    }
    setShapeExpression(fillOpacity, effectReference + '(12)>0?100:0');
    setShapeExpression(fillColor, effectReference + '(13)');
    setShapeExpression(strokeOpacity, effectReference + '(14)>0?100:0');
    setShapeExpression(strokeColor, effectReference + '(15)');
    setShapeExpression(strokeWidth, 'Math.max(0,' + effectReference + '(16))');
    if (fillOpacity.expressionError || fillColor.expressionError ||
        strokeOpacity.expressionError || strokeColor.expressionError ||
        strokeWidth.expressionError) {
      throw new Error("pseudo-style-expression-invalid");
    }
  }

  function createEllipseShape(layer, contents, context, template) {
    if (!template || template.contract.effectId !== "shape.circle" || template.contract.schemaVersion !== 3) {
      throw new Error("pseudo-template-shape-mismatch: circle");
    }
    var ellipse = contents.addProperty("ADBE Vector Shape - Ellipse");
    var size = ellipse.property("ADBE Vector Ellipse Size");
    var fill;
    var fillIndex;
    var stroke;
    var strokeIndex;
    var fillColor;
    var fillOpacity;
    var strokeColor;
    var strokeOpacity;
    var strokeWidth;
    var pseudoEffect;
    var effectReference;
    ellipse.name = template.contract.layerDisplayName;
    pseudoEffect = applyPseudoEffectTemplate(layer, context, template);
    effectReference = "effect(" + JSON.stringify(pseudoEffect.name) + ")";
    if (lastShapePseudoTrace) lastShapePseudoTrace.effectReference = effectReference;
    setShapeExpression(size, 'r=Math.max(0,' + effectReference + '(1));[r*2,r*2]');
    if (!size || size.expressionError) throw new Error("pseudo-expression-invalid");

    stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
    strokeIndex = stroke && stroke.propertyIndex;
    fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fillIndex = fill && fill.propertyIndex;
    fill = fillIndex ? contents.property(fillIndex) : null;
    stroke = strokeIndex ? contents.property(strokeIndex) : null;
    fillColor = fill && fill.property("ADBE Vector Fill Color");
    fillOpacity = fill && fill.property("ADBE Vector Fill Opacity");
    strokeColor = stroke && stroke.property("ADBE Vector Stroke Color");
    strokeOpacity = stroke && stroke.property("ADBE Vector Stroke Opacity");
    strokeWidth = stroke && stroke.property("ADBE Vector Stroke Width");
    if (!fillColor || !fillOpacity || !strokeColor || !strokeOpacity || !strokeWidth) {
      throw new Error("pseudo-style-properties-unavailable");
    }
    setShapeExpression(fillOpacity, effectReference + '(3)>0?100:0');
    setShapeExpression(fillColor, effectReference + '(4)');
    setShapeExpression(strokeOpacity, effectReference + '(5)>0?100:0');
    setShapeExpression(strokeColor, effectReference + '(6)');
    setShapeExpression(strokeWidth, 'Math.max(0,' + effectReference + '(7))');
    if (fillOpacity.expressionError || fillColor.expressionError ||
        strokeOpacity.expressionError || strokeColor.expressionError ||
        strokeWidth.expressionError) {
      throw new Error("pseudo-style-expression-invalid");
    }
  }

  function bindPolygonShapeStyle(contents, effectReference, parameters) {
    var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
    var strokeIndex = stroke && stroke.propertyIndex;
    var fill = contents.addProperty("ADBE Vector Graphic - Fill");
    var fillIndex = fill && fill.propertyIndex;
    // Keep the stroke above the fill, and reacquire operators only after the
    // indexed group is complete so no stale AE Property handles are reused.
    stroke = strokeIndex ? contents.property(strokeIndex) : null;
    fill = fillIndex ? contents.property(fillIndex) : null;
    var fillColor = fill && fill.property("ADBE Vector Fill Color");
    var fillOpacity = fill && fill.property("ADBE Vector Fill Opacity");
    var strokeColor = stroke && stroke.property("ADBE Vector Stroke Color");
    var strokeOpacity = stroke && stroke.property("ADBE Vector Stroke Opacity");
    var strokeWidth = stroke && stroke.property("ADBE Vector Stroke Width");
    if (!fillColor || !fillOpacity || !strokeColor || !strokeOpacity || !strokeWidth) {
      throw new Error("pseudo-style-properties-unavailable");
    }
    setShapeExpression(fillOpacity, effectReference + '(' + parameters.fillEnabled + ')>0?100:0');
    setShapeExpression(fillColor, effectReference + '(' + parameters.fillColor + ')');
    setShapeExpression(strokeOpacity, effectReference + '(' + parameters.strokeEnabled + ')>0?100:0');
    setShapeExpression(strokeColor, effectReference + '(' + parameters.strokeColor + ')');
    setShapeExpression(strokeWidth, 'Math.max(0,' + effectReference + '(' + parameters.strokeWidth + '))');
    if (fillOpacity.expressionError || fillColor.expressionError ||
        strokeOpacity.expressionError || strokeColor.expressionError || strokeWidth.expressionError) {
      throw new Error("pseudo-style-expression-invalid");
    }
  }

  function createPolygonShape(layer, contents, isStar, context, template) {
    var expectedEffectId = "shape.triangle";
    var expectedVersion = 1;
    if (isStar) { expectedEffectId = "shape.star"; expectedVersion = 2; }
    if (!template || template.contract.effectId !== expectedEffectId || template.contract.schemaVersion !== expectedVersion) {
      throw new Error("pseudo-template-shape-mismatch: " + (isStar ? "star" : "triangle"));
    }
    var star = contents.addProperty("ADBE Vector Shape - Star");
    var type = star.property("ADBE Vector Star Type");
    var points = star.property("ADBE Vector Star Points");
    var outerRadius = star.property("ADBE Vector Star Outer Radius");
    var rotation = star.property("ADBE Vector Star Rotation");
    var outerRoundness = star.property("ADBE Vector Star Outer Roundness") ||
      star.property("ADBE Vector Star Outer Roundess");
    var innerRadius;
    var innerRoundness;
    var pseudoEffect;
    var effectReference;
    var parameters;
    var minimumPoints = 3;
    star.name = template.contract.layerDisplayName;
    if (!type || !points || !outerRadius || !rotation || !outerRoundness) {
      throw new Error("pseudo-geometry-properties-unavailable");
    }
    type.setValue(isStar ? 1 : 2);
    if (isStar) {
      innerRadius = star.property("ADBE Vector Star Inner Radius");
      innerRoundness = star.property("ADBE Vector Star Inner Roundness") ||
        star.property("ADBE Vector Star Inner Roundess");
      if (!innerRadius || !innerRoundness) {
        throw new Error("pseudo-geometry-properties-unavailable");
      }
    }
    pseudoEffect = applyPseudoEffectTemplate(layer, context, template);
    effectReference = "effect(" + JSON.stringify(pseudoEffect.name) + ")";
    parameters = template.definition.parameters;
    if (lastShapePseudoTrace) lastShapePseudoTrace.effectReference = effectReference;
    setShapeExpression(points, 'Math.max(' + minimumPoints + ',Math.min(100,Math.round(' + effectReference + '(' + parameters.points + '))))');
    setShapeExpression(outerRadius, 'Math.max(0,' + effectReference + '(' + parameters.outerRadius + '))');
    setShapeExpression(rotation, effectReference + '(' + parameters.rotation + ')');
    setShapeExpression(outerRoundness, 'Math.max(0,Math.min(100,' + effectReference + '(' + parameters.outerRoundness + ')))');
    if (isStar) {
      setShapeExpression(innerRadius, 'Math.max(0,Math.min(' + effectReference + '(' + parameters.innerRadius + '),' + effectReference + '(' + parameters.outerRadius + ')))');
      setShapeExpression(innerRoundness, 'Math.max(0,Math.min(100,' + effectReference + '(' + parameters.innerRoundness + ')))');
    }
    if (points.expressionError || outerRadius.expressionError || rotation.expressionError ||
        outerRoundness.expressionError || (isStar && (innerRadius.expressionError || innerRoundness.expressionError))) {
      throw new Error("pseudo-expression-invalid: polygon geometry");
    }
    bindPolygonShapeStyle(contents, effectReference, parameters);
  }

  function createShapeLayer(context, modifier, extensionRoot) {
    // AE's ExtendScript evaluates an unparenthesized chained conditional
    // differently from V8. Use explicit branches to keep ordinary clicks on v7.
    var templateId = null;
    var languageId = resolveLayerLanguage(context.languageId);
    if (modifier === "none") {
      templateId = "shape.roundedRectangle/v7/" + languageId;
    } else if (modifier === "alt") {
      templateId = "shape.circle/v3/" + languageId;
    } else if (modifier === "ctrl") {
      templateId = "shape.triangle/v1/" + languageId;
    } else if (modifier === "shift") {
      templateId = "shape.star/v2/" + languageId;
    }
    var template = templateId ? preflightPseudoEffectTemplate(extensionRoot, templateId) : null;
    lastShapePseudoTrace = template ? {
      revision: "shape-boundary-1", aeVersion: String(app.version), modifier: modifier,
      templateId: templateId, file: template.file.fsName,
      expectedMatchName: template.contract.matchName, expectedMarker: template.contract.marker,
      catalogSha256: template.definition.sha256, snapshots: []
    } : null;
    var layer = context.comp.layers.addShape();
    var root;
    var group;
    var contents;
    try {
      root = layer.property("ADBE Root Vectors Group");
      group = root.addProperty("ADBE Vector Group");
      contents = group.property("ADBE Vectors Group");
      layer.name = uniqueLayerName(context.comp, template.contract.layerDisplayName, layer);
      group.name = layer.name;
      if (modifier === "alt") {
        createEllipseShape(layer, contents, context, template);
      } else if (modifier === "ctrl") {
        createPolygonShape(layer, contents, false, context, template);
      } else if (modifier === "shift") {
        createPolygonShape(layer, contents, true, context, template);
      } else {
        createRoundedRectangleShape(layer, contents, context, template);
      }
      setLayerCentered(layer, context.comp, [0, 0]);
      var result = finishCreatedLayer(layer, context);
      if (template.contract.usesEnglishControls) result.notice = "shape-controls-english";
      return result;
    } catch (error) {
      var tracePath = writeShapePseudoTrace(error);
      try { layer.remove(); } catch (ignoreCleanup) {}
      for (var index = 0; index < context.selection.length; index += 1) {
        try { context.selection[index].selected = true; } catch (ignoreSelectionRestore) {}
      }
      if (tracePath) throw new Error(String(error) + "; trace=" + tracePath);
      throw error;
    }
  }

  function createAdjustmentLayer(context) {
    var comp = context.comp;
    var layer = comp.layers.addSolid(
      [1, 1, 1],
      uniqueLayerName(comp, getLayerDisplayName("adjustment", context.languageId), null),
      comp.width,
      comp.height,
      comp.pixelAspect,
      comp.duration
    );
    layer.adjustmentLayer = true;
    return finishCreatedLayer(layer, context);
  }

  function readLayerPositionForController(layer) {
    var anchor = layerTransformProperty(layer, "ADBE Anchor Point");
    var position = layerTransformProperty(layer, "ADBE Position");
    var value = position && position.value;
    var compPoint;
    if (layer && layer.parent && anchor) {
      try {
        if (typeof layer.sourcePointToComp === "function") {
          compPoint = layer.sourcePointToComp(anchor.value || [0, 0]);
        }
      } catch (ignoreControllerSourcePoint) {}
      try {
        if (!compPoint && typeof layer.toComp === "function") {
          compPoint = layer.toComp(anchor.value || [0, 0, 0]);
        }
      } catch (ignoreControllerToComp) {}
      if (compPoint && compPoint.length >= 2) {
        return [
          Number(compPoint[0]) || 0,
          Number(compPoint[1]) || 0,
          compPoint.length > 2 ? Number(compPoint[2]) || 0 : 0
        ];
      }
    }
    if (!value || value.length < 2) return null;
    return [
      Number(value[0]) || 0,
      Number(value[1]) || 0,
      value.length > 2 ? Number(value[2]) || 0 : 0
    ];
  }

  function averageControllerPosition(layers, comp) {
    var total = [0, 0, 0];
    var valid = 0;
    var index;
    var position;
    for (index = 0; index < layers.length; index += 1) {
      position = readLayerPositionForController(layers[index]);
      if (position) {
        total[0] += position[0];
        total[1] += position[1];
        total[2] += position[2];
        valid += 1;
      }
    }
    return valid > 0
      ? [total[0] / valid, total[1] / valid, total[2] / valid]
      : [comp.width / 2, comp.height / 2, 0];
  }

  function createGuideNull(context, position, isThreeD, name) {
    var layer = context.comp.layers.addNull(context.comp.duration);
    var anchor;
    var targetPosition;
    try {
      anchor = [Number(layer.width || 100) / 2, Number(layer.height || 100) / 2];
      targetPosition = [position[0], position[1]];
      layer.name = uniqueLayerName(context.comp, name || getLayerDisplayName("null", context.languageId), layer);
      layer.guideLayer = true;
      layer.threeDLayer = !!isThreeD;
      if (isThreeD) {
        anchor.push(0);
        targetPosition.push(position.length > 2 ? position[2] : 0);
      }
      layerTransformProperty(layer, "ADBE Anchor Point").setValue(anchor);
      layerTransformProperty(layer, "ADBE Position").setValue(targetPosition);
      applyLayerTiming(layer, context);
      return layer;
    } catch (error) {
      try { layer.remove(); } catch (cleanupError) {
        throw new Error("null-initialization-rollback-failed: " + error.toString());
      }
      throw error;
    }
  }

  function validateControllerSelection(selection) {
    var index;
    for (index = 0; index < selection.length; index += 1) {
      if (!selection[index] || selection[index].locked || selection[index].parent) {
        return { ok: false, reason: "invalid-selection", detail: "locked-missing-or-parented-layer" };
      }
    }
    return { ok: true };
  }

  function nullTransformSnapshot(layer) {
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Position_2",
      "ADBE Scale", "ADBE Orientation", "ADBE Rotate X", "ADBE Rotate Y", "ADBE Rotate Z", "ADBE Skew", "ADBE Skew Axis"];
    var values = [];
    var index;
    var property;
    var value;
    var position = layerTransformProperty(layer, "ADBE Position");
    for (index = 0; index < names.length; index += 1) {
      if (names[index].indexOf("ADBE Position_") === 0 && !(position && position.dimensionsSeparated)) continue;
      if (!layer.threeDLayer && (names[index] === "ADBE Position_2" || names[index] === "ADBE Orientation" ||
          names[index] === "ADBE Rotate X" || names[index] === "ADBE Rotate Y")) continue;
      property = layerTransformProperty(layer, names[index]);
      if (!property) continue;
      // Native parenting compensates transforms. Animated/expression-driven
      // transforms need an animation-aware reparenting tool, not this creator.
      if (Number(property.numKeys || 0) > 0 || property.expressionEnabled) return null;
      if (names[index] === "ADBE Position" && property.dimensionsSeparated) continue;
      value = property.value;
      if (typeof property.setValue === "function") {
        values.push({ name: names[index], value: value && typeof value.slice === "function" ? value.slice(0) : value });
      }
    }
    return { layer: layer, parent: layer.parent, values: values };
  }

  function readNullAnchorPosition(layer, time) {
    var property = layerTransformProperty(layer, "ADBE Position");
    var value;
    var axis;
    var index;
    var dimensions = layer.threeDLayer ? 3 : 2;
    if (!property || !layerTransformProperty(layer, "ADBE Anchor Point")) return null;
    if (property.dimensionsSeparated) {
      value = [];
      for (index = 0; index < dimensions; index += 1) {
        axis = layerTransformProperty(layer, "ADBE Position_" + index);
        if (!axis) return null;
        value.push(creationPropertyValueAtTime(axis, time));
      }
    } else {
      value = creationPropertyValueAtTime(property, time);
    }
    if (!value || value.length < dimensions) return null;
    for (index = 0; index < dimensions; index += 1) {
      if (!isFinite(Number(value[index]))) return null;
    }
    // Preflight excludes existing parents: these are world anchor coordinates,
    // never camera-projected screen coordinates (particularly important in 3D).
    return [Number(value[0]), Number(value[1]), dimensions === 3 ? Number(value[2]) : 0];
  }

  function createNullLayer(context, modifier) {
    var validation = validateControllerSelection(context.selection);
    var controllers = [];
    var snapshots = [];
    var positions = [];
    var attempted = [];
    var controller;
    var target;
    var position;
    var targetContext;
    var index;
    var propertyIndex;
    var snapshot;
    var bounds;
    var total = [0, 0, 0];
    var hasThreeD = false;
    var rollbackFailed = false;
    var isThreeD = modifier === "shift";
    if (!validation.ok) return { ok: false, reason: "invalid-selection", detail: "null-unsafe-selection" };

    // Prepare the entire batch before adding a layer; Alt must not fail halfway
    // through because a later selected layer is unsafe or has no usable position.
    for (index = 0; index < context.selection.length; index += 1) {
      target = context.selection[index];
      snapshot = nullTransformSnapshot(target);
      if (!snapshot) return { ok: false, reason: "invalid-selection", detail: "null-unsafe-transform" };
      position = readNullAnchorPosition(target);
      if (!position || !isFinite(Number(target.inPoint)) || !isFinite(Number(target.outPoint))) {
        return { ok: false, reason: "invalid-selection", detail: "null-position-unavailable" };
      }
      snapshots.push(snapshot);
      positions.push(position);
      total[0] += position[0]; total[1] += position[1]; total[2] += position[2];
      if (target.threeDLayer) hasThreeD = true;
    }
    isThreeD = isThreeD || hasThreeD;
    position = context.selection.length
      ? [total[0] / context.selection.length, total[1] / context.selection.length, total[2] / context.selection.length]
      : [context.comp.width / 2, context.comp.height / 2, 0];
    if (modifier !== "alt" && modifier !== "ctrl" && context.selection.length && !hasThreeD) {
      bounds = selectionCompBounds(context);
      if (!bounds) return { ok: false, reason: "invalid-selection", detail: "null-position-unavailable" };
      position = [(bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2, 0];
    }

    try {
      if (modifier === "alt" && context.selection.length > 0) {
        for (index = 0; index < context.selection.length; index += 1) {
          target = context.selection[index];
          position = positions[index];
          targetContext = {
            comp: context.comp,
            selection: [target],
            start: Number(target.inPoint),
            end: Number(target.outPoint),
            insertionIndex: Number(target.index),
            insertionLayer: target
          };
          controller = createGuideNull(targetContext, position, !!target.threeDLayer, getLayerDisplayName("null", context.languageId));
          controllers.push(controller);
          placeLayerAboveSelection(controller, targetContext);
          attempted.push(snapshots[index]);
          // Assign .parent, not setParentWithJump: AE compensates the local
          // transform so the original image stays in place.
          target.parent = controller;
        }
      } else {
        controller = createGuideNull(context, position, isThreeD, getLayerDisplayName("null", context.languageId));
        controllers.push(controller);
        placeLayerAboveSelection(controller, context);
        for (index = 0; index < context.selection.length; index += 1) {
          attempted.push(snapshots[index]);
          context.selection[index].parent = controller;
        }
      }

      selectOnlyLayers(controllers, context.comp);
      return {
        ok: true,
        createdLayers: controllers.length,
        updatedLayers: context.selection.length,
        createdItems: 0
      };
    } catch (error) {
      if (String(error).indexOf("null-initialization-rollback-failed") >= 0) rollbackFailed = true;
      for (index = attempted.length - 1; index >= 0; index -= 1) {
        snapshot = attempted[index];
        try {
          snapshot.layer.parent = snapshot.parent;
          for (propertyIndex = 0; propertyIndex < snapshot.values.length; propertyIndex += 1) {
            layerTransformProperty(snapshot.layer, snapshot.values[propertyIndex].name).setValue(snapshot.values[propertyIndex].value);
          }
        } catch (restoreError) { rollbackFailed = true; }
      }
      for (index = controllers.length - 1; index >= 0; index -= 1) {
        try { controllers[index].remove(); } catch (removeError) { rollbackFailed = true; }
      }
      selectOnlyLayers(context.selection, context.comp);
      return { ok: false, reason: "host-error", detail: rollbackFailed ? "null-rollback-failed" : "null-create-failed" };
    }
  }

  function expressionLayerName(name) {
    return String(name || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  function addCameraControllerControls(controller, position) {
    var positionProperty = layerTransformProperty(controller, "ADBE Position");
    var rotateX = layerTransformProperty(controller, "ADBE Rotate X");
    var rotateY = layerTransformProperty(controller, "ADBE Rotate Y");
    var rotateZ = layerTransformProperty(controller, "ADBE Rotate Z");
    addLayerControl(controller, "ADBE Layer Control", "Nya 目标图层", 0);
    addLayerControl(controller, "ADBE Slider Control", "Nya 相机位置 X", position[0]);
    addLayerControl(controller, "ADBE Slider Control", "Nya 相机位置 Y", position[1]);
    addLayerControl(controller, "ADBE Slider Control", "Nya 相机位置 Z", position[2]);
    addLayerControl(controller, "ADBE Angle Control", "Nya 相机旋转 X", 0);
    addLayerControl(controller, "ADBE Angle Control", "Nya 相机旋转 Y", 0);
    addLayerControl(controller, "ADBE Angle Control", "Nya 相机旋转 Z", 0);
    addLayerControl(controller, "ADBE Checkbox Control", "Nya 自动移动", 0);
    addLayerControl(controller, "ADBE Slider Control", "Nya 移动速度", 0);
    addLayerControl(controller, "ADBE Slider Control", "Nya 镜头焦距", 35);
    addLayerControl(controller, "ADBE Checkbox Control", "Nya 镜头景深", 0);
    addLayerControl(controller, "ADBE Checkbox Control", "Nya 焦点自动", 0);
    addLayerControl(controller, "ADBE Slider Control", "Nya 焦点距离", 1000);
    addLayerControl(controller, "ADBE Slider Control", "Nya 抖动强度", 0);
    addLayerControl(controller, "ADBE Slider Control", "Nya 抖动频率", 2);
    setShapeExpression(positionProperty, [
      'base=[effect("Nya 相机位置 X")(1),effect("Nya 相机位置 Y")(1),effect("Nya 相机位置 Z")(1)];',
      'moving=effect("Nya 自动移动")(1)>0;',
      'speed=effect("Nya 移动速度")(1);',
      'amount=Math.max(0,effect("Nya 抖动强度")(1));',
      'frequency=Math.max(0,effect("Nya 抖动频率")(1));',
      'result=base+[0,0,moving?time*speed:0];',
      'amount>0?result+(wiggle(frequency,amount)-value):result;'
    ].join("\n"));
    setShapeExpression(rotateX, 'effect("Nya 相机旋转 X")(1)');
    setShapeExpression(rotateY, 'effect("Nya 相机旋转 Y")(1)');
    setShapeExpression(rotateZ, 'effect("Nya 相机旋转 Z")(1)');
  }

  function configureCameraFromController(camera, controller, comp) {
    var options = camera.property("ADBE Camera Options Group");
    var zoom = options && options.property("ADBE Camera Zoom");
    var depth = options && options.property("ADBE Camera Depth of Field");
    var focus = options && options.property("ADBE Camera Focus Distance");
    var pointOfInterest = layerTransformProperty(camera, "ADBE Point of Interest");
    var controllerName = expressionLayerName(controller.name);
    if (zoom) setShapeExpression(zoom, 'thisComp.width*thisComp.layer("' + controllerName + '").effect("Nya 镜头焦距")(1)/36');
    if (depth) setShapeExpression(depth, 'thisComp.layer("' + controllerName + '").effect("Nya 镜头景深")(1)>0?1:0');
    if (focus) setShapeExpression(focus, [
      'ctrl=thisComp.layer("' + controllerName + '");',
      'target=ctrl.effect("Nya 目标图层")(1);',
      'autoFocus=ctrl.effect("Nya 焦点自动")(1)>0;',
      'autoFocus&&target?length(toWorld([0,0,0]),target.toWorld(target.anchorPoint)):ctrl.effect("Nya 焦点距离")(1);'
    ].join("\n"));
    if (pointOfInterest) setShapeExpression(pointOfInterest, [
      'ctrl=thisComp.layer("' + controllerName + '");',
      'target=ctrl.effect("Nya 目标图层")(1);',
      'target?fromWorld(target.toWorld(target.anchorPoint)):value;'
    ].join("\n"));
  }

  function setCamera35mm(camera, comp) {
    var options = camera.property("ADBE Camera Options Group");
    var zoom = options && options.property("ADBE Camera Zoom");
    if (zoom) zoom.setValue(Number(comp.width) * 35 / 36);
  }

  function setCameraRigExpression(property, expression, label) {
    if (!property || !setShapeExpression(property, expression) || property.expressionError) {
      throw new Error("camera-expression-invalid: " + label +
        (property && property.expressionError ? " (" + property.expressionError + ")" : ""));
    }
  }

  function recordCameraRigDiagnostic(stage, context, camera, controller, error) {
    var report = { stage: stage, selectedLayers: 0, cameraEffects: -1, controllerEffects: -1, controllerParameters: -1 };
    var group;
    try { report.selectedLayers = (context.comp.selectedLayers || []).length; } catch (ignoreSelection) {}
    try {
      group = camera && camera.property("ADBE Effect Parade");
      if (group) report.cameraEffects = group.numProperties;
    } catch (ignoreCameraEffects) {}
    try {
      group = controller && controller.property("ADBE Effect Parade");
      if (group) {
        report.controllerEffects = group.numProperties;
        if (group.numProperties) report.controllerParameters = group.property(group.numProperties).numProperties;
      }
    } catch (ignoreControllerEffects) {}
    if (error) {
      var code = String(error).replace(/^Error:\s*/, "").match(/^[a-z][a-z0-9-]*/i);
      report.errorCode = code ? code[0] : "host-exception";
      var positionFailure = String(error).match(/camera-position-control-clamped:\s*(position\.[xyz])\s+expected=([-\d.]+)\s+actual=([-\d.]+)/);
      if (positionFailure) {
        report.parameter = positionFailure[1];
        report.expected = Number(positionFailure[2]);
        report.actual = Number(positionFailure[3]);
      }
    }
    // Keep paths, layer names and expression text out of the local report.
    try {
      var folder = new Folder(Folder.userData.fsName + "/NYAWORKS");
      if (!folder.exists && !folder.create()) return;
      var file = new File(folder.fsName + "/camera-rig-" +
        (context.selection && context.selection.length ? "with-selection" : "without-selection") +
        (error ? "-failure" : "-success") + ".json");
      file.encoding = "UTF-8";
      if (!file.open("w")) return;
      try { file.write(JSON.stringify(report)); } finally { file.close(); }
    } catch (ignoreDiagnosticWrite) {}
  }

  function addCameraPseudoControls(controller, position, context, template) {
    var effect = applyPseudoEffectTemplate(controller, context, template, true);
    var parade = controller.property("ADBE Effect Parade");
    if (!parade || parade.numProperties !== 1 ||
        !parade.property(1) || parade.property(1).matchName !== template.contract.matchName) {
      throw new Error("camera-effect-position-mismatch");
    }
    var indexes = template.definition.parameters;
    // The controller owns exactly one effect. Numeric lookup is independent of
    // localized names; successful script lookup does not prove render-time access.
    var effects = "effect(1)";
    var axisIds = ["position.x", "position.y", "position.z"];
    var index;
    var parameter;
    var actual;
    lastShapePseudoTrace = null;
    // Hidden Layer Controls can be readable yet reject writes. Validate the
    // new selector before returning a controller with an unusable target group.
    try {
      parameter = effect.property(indexes["target.layer"]);
      if (!parameter || typeof parameter.setValue !== "function") throw new Error("missing-control");
      parameter.setValue(0);
      if (Number(parameter.value) !== 0) throw new Error("default-not-restored");
    } catch (targetError) {
      throw new Error("camera-target-control-unavailable: " + targetError.toString());
    }
    // Keep the creation origin on the native property, outside the effect's
    // Reset command. The three effect sliders are zero-centered offsets.
    var positionProperty = layerTransformProperty(controller, "ADBE Position");
    positionProperty.setValue(position);
    for (index = 0; index < axisIds.length; index += 1) {
      parameter = effect.property(indexes[axisIds[index]]);
      if (!parameter || typeof parameter.setValue !== "function") {
        throw new Error("camera-position-control-unavailable: " + axisIds[index]);
      }
      parameter.setValue(0);
      actual = Number(parameter.value);
      // AE's slider controls can round to their displayed two decimal places.
      if (!isFinite(actual) || Math.abs(actual) > 0.01) {
        throw new Error("camera-position-control-clamped: " + axisIds[index] +
          " expected=0 actual=" + actual);
      }
    }
    setCameraRigExpression(positionProperty, [
      "base=[value[0]+" + effects + "(" + indexes["position.x"] + "),value[1]+" + effects + "(" + indexes["position.y"] + "),value[2]+" + effects + "(" + indexes["position.z"] + ")];",
      "moving=" + effects + "(" + indexes["motion.enabled"] + ")>0;",
      "var nyaMotionSpeed=" + effects + "(" + indexes["motion.speed"] + ");",
      "amount=Math.max(0," + effects + "(" + indexes["shake.strength"] + "));",
      "frequency=Math.max(0," + effects + "(" + indexes["shake.frequency"] + "));",
      "result=[base[0],base[1],base[2]+(moving?time*nyaMotionSpeed:0)];",
      "amount>0&&frequency>0?result+(wiggle(frequency,amount)-value):result;"
    ].join("\n"), "position");
    setCameraRigExpression(layerTransformProperty(controller, "ADBE Rotate X"), effects + "(" + indexes["rotation.x"] + ")", "rotation.x");
    setCameraRigExpression(layerTransformProperty(controller, "ADBE Rotate Y"), effects + "(" + indexes["rotation.y"] + ")", "rotation.y");
    setCameraRigExpression(layerTransformProperty(controller, "ADBE Rotate Z"), effects + "(" + indexes["rotation.z"] + ")", "rotation.z");
    return effect;
  }

  function configureCameraFromPseudo(camera, effect, template) {
    var options = camera.property("ADBE Camera Options Group");
    var indexes = template.definition.parameters;
    var source = "thisLayer.parent.effect(1)";
    setCameraRigExpression(options && options.property("ADBE Camera Zoom"),
      "thisComp.width*" + source + "(" + indexes["lens.focalLength"] + ")/36", "zoom");
    setCameraRigExpression(options && options.property("ADBE Camera Depth of Field"),
      source + "(" + indexes["lens.depthOfField"] + ")>0?1:0", "depthOfField");
    setCameraRigExpression(options && options.property("ADBE Camera Focus Distance"), [
      "ctrl=thisLayer.parent;",
      "target=null;",
      "try{target=ctrl.effect(1)(" + indexes["target.layer"] + ");}catch(ignoreMissingTarget){}",
      "if(target&&target.index===thisLayer.index)target=null;",
      "autoFocus=" + source + "(" + indexes["focus.auto"] + ")>0;",
      "autoFocus&&target?length(toWorld([0,0,0]),target.toWorld(target.anchorPoint)):" + source + "(" + indexes["focus.distance"] + ");"
    ].join("\n"), "focusDistance");
    setCameraRigExpression(layerTransformProperty(camera, "ADBE Anchor Point"), [
      "ctrl=thisLayer.parent;",
      "target=null;",
      "try{target=ctrl.effect(1)(" + indexes["target.layer"] + ");}catch(ignoreMissingTarget){}",
      "if(target&&target.index===thisLayer.index)target=null;",
      "target?ctrl.fromWorld(target.toWorld(target.anchorPoint)):value;"
    ].join("\n"), "pointOfInterest");
  }

  function createCameraRig(context, modifier, extensionRoot) {
    var comp = context.comp;
    var center;
    var template = preflightPseudoEffectTemplate(
      extensionRoot, "camera.rig/v3/" + resolveLayerLanguage(context.languageId)
    );
    var commandId = 0;
    var camera = null;
    var controller = null;
    var effect;
    var result;
    var rollbackFailed = false;
    var stage = "read-selected-position";
    if (modifier === "ctrl") {
      commandId = findLocalizedMenuCommand([
        "Camera Settings...", "Camera Settings…",
        "摄像机设置...", "摄像机设置…", "相机设置...", "相机设置…",
        "攝影機設定...", "攝影機設定…",
        "カメラ設定...", "カメラ設定…", "카메라 설정...", "카메라 설정…"
      ]);
      if (!commandId) return { ok: false, reason: "host-error", detail: "camera-settings-unavailable" };
    }
    try {
      center = averageControllerPosition(context.selection, comp);
      stage = "create-camera";
      camera = comp.layers.addCamera(uniqueLayerName(comp, getLayerDisplayName("camera", context.languageId), null), [center[0], center[1]]);
      stage = "create-controller";
      setCamera35mm(camera, comp);
      applyLayerTiming(camera, context);
      controller = createGuideNull(context, center, true, getLayerDisplayName("cameraController", context.languageId));
      lastShapePseudoTrace = null;
      stage = "apply-preset";
      effect = addCameraPseudoControls(controller, center, context, template);
      stage = "bind-camera";
      camera.parent = controller;
      // AE preserves the camera's world coordinates when parenting it.
      var localPosition = layerTransformProperty(camera, "ADBE Position");
      var localPointOfInterest = layerTransformProperty(camera, "ADBE Anchor Point");
      if (!localPosition || !localPointOfInterest) throw new Error("camera-transform-unavailable");
      localPosition.setValue([0, 0, -1000]);
      localPointOfInterest.setValue([0, 0, 0]);
      configureCameraFromPseudo(camera, effect, template);
      stage = "finish-layers";
      placeLayerAboveSelection(camera, context);
      if (typeof controller.moveBefore === "function") controller.moveBefore(camera);
      selectOnlyLayers([controller], comp);
      result = { ok: true, createdLayers: 2, updatedLayers: 0, createdItems: 0 };
      if (commandId) {
        selectOnlyLayers([camera], comp);
        if (!executeMenuCommand(commandId)) throw new Error("camera-settings-unavailable");
        selectOnlyLayers([controller], comp);
      }
      stage = "verify-final-effect";
      var finalEffects = controller.property("ADBE Effect Parade");
      if (!finalEffects || finalEffects.numProperties !== 1) {
        throw new Error("camera-final-effect-missing");
      }
      validatePseudoEffectInstance(finalEffects.property(1), template);
      if (template.contract.usesEnglishControls) result.notice = "camera-controls-english";
      recordCameraRigDiagnostic("complete", context, camera, controller, null);
      return result;
    } catch (error) {
      recordCameraRigDiagnostic(stage, context, camera, controller, error);
      if (String(error).indexOf("null-initialization-rollback-failed") >= 0) rollbackFailed = true;
      if (controller) {
        try { controller.remove(); } catch (controllerError) { rollbackFailed = true; }
      }
      if (camera) {
        try { camera.remove(); } catch (cameraError) { rollbackFailed = true; }
      }
      try { selectOnlyLayers(context.selection, comp); } catch (selectionError) { rollbackFailed = true; }
      return { ok: false, reason: "host-error", detail: rollbackFailed ? "camera-rollback-failed: " + error : String(error) };
    }
  }

  function projectItemNameExists(name) {
    var project = app.project;
    var index;
    if (!project) return false;
    for (index = 1; index <= Number(project.numItems || 0); index += 1) {
      if (project.item(index) && project.item(index).name === name) return true;
    }
    return false;
  }

  function uniqueProjectItemName(baseName) {
    var candidate = baseName;
    var suffix = 2;
    while (projectItemNameExists(candidate)) {
      candidate = baseName + " " + suffix;
      suffix += 1;
    }
    return candidate;
  }

  function selectedLayerIndices(selection) {
    var indices = [];
    var index;
    for (index = 0; index < selection.length; index += 1) {
      indices.push(Number(selection[index].index));
    }
    indices.sort(function (first, second) { return first - second; });
    return indices;
  }

  function findLayerForSource(comp, source) {
    var index;
    var layer;
    for (index = 1; index <= comp.numLayers; index += 1) {
      layer = comp.layer(index);
      if (layer && layer.source === source) return layer;
    }
    return comp.selectedLayers && comp.selectedLayers.length === 1
      ? comp.selectedLayers[0]
      : null;
  }

  function shiftPropertyForCrop(property, offsetX, offsetY) {
    var value;
    var index;
    if (!property || property.expressionEnabled || property.expression) return false;
    try {
      if (Number(property.numKeys || 0) > 0) {
        for (index = 1; index <= property.numKeys; index += 1) {
          value = property.keyValue(index);
          if (typeof offsetY === "undefined") {
            value = Number(value) - offsetX;
          } else {
            if (!value || value.length < 2) return false;
            value = value.slice(0);
            value[0] = Number(value[0]) - offsetX;
            value[1] = Number(value[1]) - offsetY;
          }
          property.setValueAtKey(index, value);
        }
        return true;
      }
      value = property.value;
      if (typeof offsetY === "undefined") {
        value = Number(value) - offsetX;
      } else {
        if (!value || value.length < 2) return false;
        value = value.slice(0);
        value[0] = Number(value[0]) - offsetX;
        value[1] = Number(value[1]) - offsetY;
      }
      property.setValue(value);
      return true;
    } catch (ignoreCropPosition) {
      return false;
    }
  }

  function positionChannelsForCrop(layer) {
    var position = layerTransformProperty(layer, "ADBE Position");
    return position && position.dimensionsSeparated
      ? [layerTransformProperty(layer, "ADBE Position_0"), layerTransformProperty(layer, "ADBE Position_1")]
      : [position];
  }

  function shiftLayerPositionForCrop(layer, offsetX, offsetY) {
    var channels = positionChannelsForCrop(layer);
    return channels.length === 2
      ? shiftPropertyForCrop(channels[0], offsetX) && shiftPropertyForCrop(channels[1], offsetY)
      : shiftPropertyForCrop(channels[0], offsetX, offsetY);
  }

  function selectionContainsLayer(selection, target) {
    var index;
    if (!target) return false;
    for (index = 0; index < selection.length; index += 1) {
      if (selection[index] === target ||
          (typeof target.id === "number" && selection[index].id === target.id)) return true;
    }
    return false;
  }

  function validatePrecomposeHierarchy(context, modifier) {
    var selection = context.selection;
    var index;
    var layer;
    var ancestor;
    var visited;
    var failure = { ok: false, reason: "invalid-selection", detail: modifier === "ctrl"
      ? "precomp-individual-dependency" : "precomp-incomplete-parent-group" };
    for (index = 0; index < selection.length; index += 1) {
      layer = selection[index];
      if (modifier === "ctrl" && layer.parent) return failure;
      visited = [layer];
      ancestor = layer.parent;
      while (ancestor) {
        if (!selectionContainsLayer(selection, ancestor) || selectionContainsLayer(visited, ancestor)) return failure;
        visited.push(ancestor);
        ancestor = ancestor.parent;
      }
    }
    // A selected parent can also have children left outside the selection.
    // Check both ends before native precompose moves anything between comps.
    for (index = 1; index <= Number(context.comp.numLayers || 0); index += 1) {
      layer = context.comp.layer(index);
      if (layer && layer.parent && selectionContainsLayer(selection, layer.parent) &&
          (modifier === "ctrl" || !selectionContainsLayer(selection, layer))) return failure;
    }
    return { ok: true };
  }

  function canCropSelection(selection) {
    var index;
    var layer;
    var position;
    var value;
    var channels;
    var channelIndex;
    var keyIndex;
    var hasHierarchy = false;
    var orientation;
    var transformNames = ["ADBE Anchor Point", "ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Scale", "ADBE Rotate Z"];
    var transformIndex;
    var transformProperty;
    for (index = 0; index < selection.length; index += 1) {
      if (selection[index].parent) hasHierarchy = true;
    }
    for (index = 0; index < selection.length; index += 1) {
      layer = selection[index];
      if (layer.locked || layerHasTrackMatteDependency(layer)) return false;
      if (hasHierarchy) {
        if (layer.source instanceof CompItem && layer.collapseTransformation) return false;
        orientation = layer.autoOrient;
        if (typeof orientation !== "undefined" && orientation !== null) {
          if (typeof AutoOrientType !== "undefined") {
            if (orientation !== AutoOrientType.NO_AUTO_ORIENT) return false;
          } else if (String(orientation) !== "NO_AUTO_ORIENT" && String(orientation) !== "AutoOrientType.NO_AUTO_ORIENT") {
            return false;
          }
        }
        for (transformIndex = 0; transformIndex < transformNames.length; transformIndex += 1) {
          transformProperty = layerTransformProperty(layer, transformNames[transformIndex]);
          if (transformProperty && (transformProperty.expressionEnabled || transformProperty.expression)) return false;
        }
      }
      if (layer.parent && selectionContainsLayer(selection, layer.parent)) continue;
      if (layer.parent) return false;
      channels = positionChannelsForCrop(layer);
      for (channelIndex = 0; channelIndex < channels.length; channelIndex += 1) {
        position = channels[channelIndex];
        if (!position || position.expressionEnabled || position.expression) return false;
        try {
          if (Number(position.numKeys || 0) > 0) {
            if (typeof position.keyValue !== "function" || typeof position.setValueAtKey !== "function") return false;
            for (keyIndex = 1; keyIndex <= position.numKeys; keyIndex += 1) {
              value = position.keyValue(keyIndex);
              if (channels.length === 2 ? !isFinite(Number(value)) : !value || value.length < 2) return false;
            }
          } else {
            if (typeof position.setValue !== "function") return false;
            value = position.value;
          }
        } catch (ignoreCropPreflight) {
          return false;
        }
        if (channels.length === 2 ? !isFinite(Number(value)) : !value || value.length < 2) return false;
      }
    }
    return true;
  }

  function trimPrecompTiming(source, layer, start, end) {
    var duration = Math.max(0.001, Number(end) - Number(start));
    var index;
    var child;
    var childStart;
    var childIn;
    var childOut;
    for (index = 1; index <= Number(source.numLayers || 0); index += 1) {
      child = source.layer(index);
      if (!child) continue;
      // Setting startTime also shifts AE's in/out points. Snapshot all three
      // before writing so the offset is applied exactly once.
      childStart = Number(child.startTime);
      childIn = Number(child.inPoint);
      childOut = Number(child.outPoint);
      child.startTime = childStart - Number(start);
      child.inPoint = Math.max(0, Math.min(duration, childIn - Number(start)));
      child.outPoint = Math.max(
        child.inPoint,
        Math.min(duration, childOut - Number(start))
      );
    }
    source.displayStartTime = 0;
    source.duration = duration;
    layer.startTime = Number(start);
    layer.inPoint = Number(start);
    layer.outPoint = Number(end);
  }

  function cropPrecompToBounds(source, layer, bounds) {
    var left = Math.floor(Number(bounds.left) + 0.000001);
    var top = Math.floor(Number(bounds.top) + 0.000001);
    var right = Math.ceil(Number(bounds.right) - 0.000001);
    var bottom = Math.ceil(Number(bounds.bottom) - 0.000001);
    var width = Math.max(4, right - left);
    var height = Math.max(4, bottom - top);
    var index;
    var child;
    for (index = 1; index <= Number(source.numLayers || 0); index += 1) {
      child = source.layer(index);
      if (!child || child.parent) continue;
      if (!shiftLayerPositionForCrop(child, left, top)) return false;
    }
    source.width = width;
    source.height = height;
    layerTransformProperty(layer, "ADBE Anchor Point").setValue([width / 2, height / 2]);
    layerTransformProperty(layer, "ADBE Position").setValue([
      left + width / 2,
      top + height / 2
    ]);
    return true;
  }

  function precomposeSelected(context, modifier) {
    var selection = context.selection;
    var topLayer = selection[0];
    var index;
    var indices;
    var name;
    var source;
    var layer;
    var bounds = null;
    var jobs = [];
    var created = [];
    var job;
    var hierarchyValidation;
    if (!selection.length) return { ok: false, reason: "no-selected-layer" };
    hierarchyValidation = validatePrecomposeHierarchy(context, modifier);
    if (!hierarchyValidation.ok) return hierarchyValidation;
    if (modifier === "alt") {
      for (index = 0; index < selection.length; index += 1) {
        if (selection[index].threeDLayer) {
          return { ok: false, reason: "invalid-selection", detail: "precomp-crop-3d-unsupported" };
        }
      }
      if (!canCropSelection(selection)) {
        return { ok: false, reason: "invalid-selection", detail: "precomp-bounds-unavailable" };
      }
      // Union visible-frame 2D geometry before native precompose shifts times.
      // A single current-frame rectangle would clip the remaining animation.
      bounds = selectionAnimationBounds(context);
      if (!bounds) {
        return { ok: false, reason: "invalid-selection", detail: "precomp-bounds-unavailable" };
      }
    }
    if (modifier === "ctrl") {
      for (index = 0; index < selection.length; index += 1) {
        if (selection[index].locked || selection[index].parent || layerHasTrackMatteDependency(selection[index])) {
          return { ok: false, reason: "invalid-selection", detail: "precomp-individual-dependency" };
        }
        jobs.push({ layer: selection[index], index: Number(selection[index].index),
          start: Number(selection[index].inPoint), end: Number(selection[index].outPoint),
          name: String(selection[index].name || "Layer") });
      }
      // Work from bottom to top; each native precompose replaces one layer.
      jobs.sort(function (first, second) { return second.index - first.index; });
      try {
        for (index = 0; index < jobs.length; index += 1) {
          job = jobs[index];
          name = uniqueProjectItemName(job.name + " " + getLayerDisplayName("precompose", context.languageId));
          source = context.comp.layers.precompose([Number(job.layer.index)], name, true);
          layer = findLayerForSource(context.comp, source);
          if (!layer) throw new Error("precomp-layer-not-found");
          created.push(layer);
          trimPrecompTiming(source, layer, job.start, job.end);
        }
        selectOnlyLayers(created, context.comp);
        return { ok: true, createdLayers: created.length, updatedLayers: 0, createdItems: created.length };
      } catch (individualError) {
        // Native precompose moves existing layers. Do not delete its output on
        // failure; the single Undo group restores the original whole batch.
        return { ok: false, reason: "host-error", detail: "precomp-partial-failure", diagnostic: String(individualError) };
      }
    }
    for (index = 1; index < selection.length; index += 1) {
      if (Number(selection[index].index) < Number(topLayer.index)) topLayer = selection[index];
    }
    indices = selectedLayerIndices(selection);
    name = uniqueProjectItemName(String(topLayer.name || "Layer") + " " + getLayerDisplayName("precompose", context.languageId));
    source = context.comp.layers.precompose(indices, name, true);
    layer = findLayerForSource(context.comp, source);
    if (!layer) return { ok: false, reason: "host-error", detail: "precomp-layer-not-found" };
    if (modifier !== "shift") trimPrecompTiming(source, layer, context.start, context.end);
    if (bounds && !cropPrecompToBounds(source, layer, bounds)) {
      return { ok: false, reason: "host-error", detail: "precomp-partial-failure" };
    }
    selectOnlyLayers([layer], context.comp);
    return { ok: true, createdLayers: 1, updatedLayers: 0, createdItems: 1 };
  }

  function propertyIsDefault(property, expected) {
    var value;
    var index;
    if (!property || Number(property.numKeys || 0) > 0 || property.expressionEnabled || property.expression) {
      return false;
    }
    value = property.value;
    if (expected && typeof expected.length === "number") {
      if (!value || value.length < expected.length) return false;
      for (index = 0; index < expected.length; index += 1) {
        if (Math.abs(Number(value[index]) - Number(expected[index])) > 0.0001) return false;
      }
      return true;
    }
    return Math.abs(Number(value) - Number(expected)) <= 0.0001;
  }

  function numbersAreClose(first, second) {
    return Math.abs(Number(first) - Number(second)) <= 0.0001;
  }

  function layerHasTrackMatteDependency(layer) {
    var matteType;
    var normalized;
    try {
      if (layer && (layer.hasTrackMatte || layer.isTrackMatte)) return true;
    } catch (ignoreModernTrackMatte) {}
    try {
      matteType = layer && layer.trackMatteType;
      if (typeof matteType === "undefined" || matteType === null) return false;
      if (typeof TrackMatteType !== "undefined") {
        return matteType !== TrackMatteType.NO_TRACK_MATTE;
      }
      normalized = String(matteType).toUpperCase();
      return normalized !== "NO_TRACK_MATTE" &&
        normalized !== "TRACKMATTETYPE.NO_TRACK_MATTE" &&
        normalized !== "0";
    } catch (ignoreLegacyTrackMatte) {
      return true;
    }
  }

  function layerUsesNormalBlending(layer) {
    var mode;
    try {
      mode = layer && layer.blendingMode;
      if (typeof mode === "undefined" || mode === null) return true;
      if (typeof BlendingMode !== "undefined") return mode === BlendingMode.NORMAL;
      mode = String(mode).toUpperCase();
      return mode === "NORMAL" || mode === "BLENDINGMODE.NORMAL";
    } catch (ignoreBlendingMode) {
      return false;
    }
  }

  function propertyTreeHasUnsafeExpression(property) {
    var count;
    var index;
    var child;
    var expression;
    if (!property) return false;
    try {
      expression = String(property.expression || "");
      if (property.expressionEnabled && expression) {
        // thisComp / comp() 在解开后会指向不同的合成；其余常见表达式
        // 通过 copyToComp 可以原样保留，不应阻塞普通解预合成。
        if (/\bthisComp\b|\bcomp\s*\(/.test(expression)) return true;
      }
    } catch (ignoreExpressionRead) {}
    try {
      count = Number(property.numProperties || 0);
      for (index = 1; index <= count; index += 1) {
        child = property.property(index);
        if (propertyTreeHasUnsafeExpression(child)) return true;
      }
    } catch (ignorePropertyTraversal) {
      return false;
    }
    return false;
  }

  function layerStylesAreActive(layerStyles) {
    var count;
    var index;
    var style;
    var propertyCount;
    var propertyIndex;
    var candidate;
    var matchName;
    if (!layerStyles) return false;
    try {
      count = Number(layerStyles.numProperties || 0);
      for (index = 1; index <= count; index += 1) {
        style = layerStyles.property(index);
        if (!style) continue;
        try {
          if (style.enabled === true) return true;
          if (style.enabled === false) continue;
        } catch (ignoreStyleEnabled) {}
        propertyCount = Number(style.numProperties || 0);
        for (propertyIndex = 1; propertyIndex <= propertyCount; propertyIndex += 1) {
          candidate = style.property(propertyIndex);
          if (!candidate) continue;
          matchName = String(candidate.matchName || candidate.name || "").toLowerCase();
          if (matchName.indexOf("enable") >= 0 && Number(candidate.value) !== 0) return true;
        }
      }
    } catch (ignoreLayerStyleTraversal) {
      return false;
    }
    return false;
  }

  function sourceContainsLayer(source, target) {
    var index;
    if (!source || !target) return false;
    for (index = 1; index <= Number(source.numLayers || 0); index += 1) {
      if (source.layer(index) === target || (typeof target.id === "number" && source.layer(index).id === target.id)) return true;
    }
    return false;
  }

  function propertyGroupHasActiveItems(group, requireExplicitEnabled) {
    var count;
    var index;
    var item;
    var enabled;
    if (!group) return false;
    try {
      count = Number(group.numProperties || 0);
      for (index = 1; index <= count; index += 1) {
        item = group.property(index);
        if (!item) continue;
        try {
          enabled = item.enabled;
          if (enabled === false) continue;
          if (requireExplicitEnabled && enabled !== true) continue;
        } catch (ignoreItemEnabled) {}
        if (requireExplicitEnabled) continue;
        return true;
      }
    } catch (ignoreActiveGroupTraversal) {
      // 无法读取组内容时宁可保守拒绝，避免静默丢失效果或遮罩。
      return true;
    }
    return false;
  }

  function validateUnprecomposeOuter(layer, comp) {
    var source = layer && layer.source;
    var transform;
    var effects;
    var masks;
    var layerStyles;
    var anchorProperty;
    var positionProperty;
    var positionValue;
    var index;
    var dependent;
    if (!layer || !source || !(source instanceof CompItem)) {
      return { ok: false, reason: "unsupported-precomp", detail: "select-one-precomp-layer" };
    }
    for (index = 1; index <= Number(comp.numLayers || 0); index += 1) {
      dependent = comp.layer(index);
      if (dependent && dependent.parent && selectionContainsLayer([layer], dependent.parent)) {
        return { ok: false, reason: "unsafe-unprecompose", detail: "outer-layer-dependency" };
      }
    }
    if (
      layer.threeDLayer ||
      layer.collapseTransformation ||
      layer.parent ||
      layer.locked ||
      layer.enabled === false ||
      layer.audioEnabled === false ||
      layer.guideLayer ||
      layer.adjustmentLayer ||
      layer.solo ||
      layer.motionBlur ||
      layer.frameBlending ||
      layer.preserveTransparency ||
      layerHasTrackMatteDependency(layer) ||
      !layerUsesNormalBlending(layer)
    ) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-layer-dependency" };
    }
    if (layer.timeRemapEnabled || Number(layer.stretch) !== 100) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-time-modification" };
    }
    if (
      !numbersAreClose(layer.inPoint, layer.startTime) ||
      !numbersAreClose(layer.outPoint, Number(layer.startTime) + Number(source.duration))
    ) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-time-trimmed" };
    }
    effects = layer.property("ADBE Effect Parade");
    masks = layer.property("ADBE Mask Parade");
    layerStyles = layer.property("ADBE Layer Styles");
    if (
      propertyGroupHasActiveItems(effects, true) ||
      propertyGroupHasActiveItems(masks, true) ||
      layerStylesAreActive(layerStyles)
    ) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-effects-masks-or-styles" };
    }
    transform = layer.property("ADBE Transform Group");
    anchorProperty = transform && transform.property("ADBE Anchor Point");
    positionProperty = transform && transform.property("ADBE Position");
    if (
      !propertyIsDefault(anchorProperty, [source.width / 2, source.height / 2]) ||
      !propertyIsDefault(transform && transform.property("ADBE Scale"), [100, 100]) ||
      !propertyIsDefault(transform && (transform.property("ADBE Rotate Z") || transform.property("ADBE Rotation")), 0) ||
      !propertyIsDefault(transform && transform.property("ADBE Orientation"), [0, 0, 0]) ||
      !propertyIsDefault(transform && transform.property("ADBE Opacity"), 100)
    ) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-transform-not-default" };
    }
    if (!positionProperty || Number(positionProperty.numKeys || 0) > 0 || positionProperty.expressionEnabled || positionProperty.expression) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-transform-not-default" };
    }
    positionValue = positionProperty.value;
    if (!positionValue || positionValue.length < 2) {
      return { ok: false, reason: "unsafe-unprecompose", detail: "outer-transform-not-default" };
    }
    return {
      ok: true,
      source: source,
      offsetX: Number(positionValue[0]) - Number(source.width) / 2,
      offsetY: Number(positionValue[1]) - Number(source.height) / 2
    };
  }

  function validateUnprecomposeSource(source) {
    var index;
    var layer;
    for (index = 1; index <= source.numLayers; index += 1) {
      layer = source.layer(index);
      if (!layer) return { ok: false, reason: "unsafe-unprecompose", detail: "missing-source-layer" };
      if (layer.matchName === "ADBE Camera Layer" || layer.matchName === "ADBE Light Layer") {
        return { ok: false, reason: "unsafe-unprecompose", detail: "camera-or-light-content" };
      }
      if (layer.locked || layerHasTrackMatteDependency(layer)) {
        return { ok: false, reason: "unsafe-unprecompose", detail: "cross-layer-dependency" };
      }
      if (layer.parent && !sourceContainsLayer(source, layer.parent)) {
        return { ok: false, reason: "unsafe-unprecompose", detail: "cross-layer-dependency" };
      }
      if (propertyTreeHasUnsafeExpression(layer)) {
        return { ok: false, reason: "unsafe-unprecompose", detail: "source-expression" };
      }
    }
    return { ok: true };
  }

  function captureLayerReference(layer) {
    // Layer.id is stable in AE 2022+, unlike a retained collection wrapper.
    // Keep a reference fallback for older hosts and isolated test adapters.
    return typeof layer.id === "number" ? { id: layer.id } : { layer: layer };
  }

  function matchesLayerReference(layer, reference) {
    return typeof reference.id === "number" ? layer.id === reference.id : layer === reference.layer;
  }

  function resolveLayerReference(comp, reference) {
    var index;
    var layer;
    for (index = 1; index <= comp.numLayers; index += 1) {
      layer = comp.layer(index);
      if (matchesLayerReference(layer, reference)) return layer;
    }
    return null;
  }

  function findAddedLayer(comp, previousReferences) {
    var index;
    var previousIndex;
    var candidate;
    var wasPresent;
    var added = null;
    for (index = 1; index <= comp.numLayers; index += 1) {
      candidate = comp.layer(index);
      wasPresent = false;
      for (previousIndex = 0; previousIndex < previousReferences.length; previousIndex += 1) {
        if (matchesLayerReference(candidate, previousReferences[previousIndex])) {
          wasPresent = true;
          break;
        }
      }
      if (!wasPresent) {
        if (added) return null;
        added = candidate;
      }
    }
    return added;
  }

  function unprecomposeSelected(context) {
    var outer = context.selection[0];
    var outerValidation;
    var sourceValidation;
    var source;
    var copies = [];
    var pairs = [];
    var copy;
    var beforeCopyCount;
    var index;
    var pairIndex;
    var parentIndex;
    var parentCopy;
    var delta;
    var offsetX;
    var offsetY;
    var anchorReference;
    var outerReference;
    var resolvedCopies = [];
    var timings = [];
    var originals = [];
    var stage = "preflight";
    var rollbackFailed = false;
    var candidate;
    var temporarySourceCopy = null;
    var originalIndex;
    var isOriginal;
    if (context.selection.length !== 1) {
      return {
        ok: false,
        reason: context.selection.length === 0 ? "no-selected-layer" : "invalid-selection"
      };
    }
    outerValidation = validateUnprecomposeOuter(outer, context.comp);
    if (!outerValidation.ok) return outerValidation;
    source = outerValidation.source;
    offsetX = Number(outerValidation.offsetX) || 0;
    offsetY = Number(outerValidation.offsetY) || 0;
    sourceValidation = validateUnprecomposeSource(source);
    if (!sourceValidation.ok) return sourceValidation;
    delta = Number(outer.startTime) - Number(source.displayStartTime || 0);
    outerReference = captureLayerReference(outer);
    for (index = 1; index <= context.comp.numLayers; index += 1) originals.push(captureLayerReference(context.comp.layer(index)));
    for (index = 1; index <= source.numLayers; index += 1) {
      candidate = source.layer(index);
      timings.push({ name: String(candidate.name), start: Number(candidate.startTime), input: Number(candidate.inPoint), output: Number(candidate.outPoint),
        parentIndex: candidate.parent ? Number(candidate.parent.index) : 0 });
    }

    try {
      for (index = source.numLayers; index >= 1; index -= 1) {
        stage = "copy-" + index;
        beforeCopyCount = Number(context.comp.numLayers);
        candidate = source.layer(index);
        if (candidate.parent) {
          // AE rejects copying a parented layer inside an Undo group. Detach
          // a temporary duplicate so the shared source is never reparented.
          temporarySourceCopy = candidate.duplicate();
          temporarySourceCopy.setParentWithJump(null);
          temporarySourceCopy.copyToComp(context.comp);
          temporarySourceCopy.remove();
          temporarySourceCopy = null;
        } else {
          candidate.copyToComp(context.comp);
        }
        if (Number(context.comp.numLayers) !== beforeCopyCount + 1) {
          throw new Error("copy-count-mismatch: " + beforeCopyCount + " -> " + context.comp.numLayers);
        }
        // AE 25.6 can insert a later copy below earlier copies. Identify the
        // sole new layer by identity, before applying any timing or position.
        copy = findAddedLayer(context.comp, originals.concat(copies));
        if (!copy) throw new Error("copy-identity-not-found-or-ambiguous");
        copies.push(captureLayerReference(copy));
        pairs.push({ sourceIndex: index, copy: copies[copies.length - 1], parentIndex: timings[index - 1].parentIndex });
        // Native copy may uniquify duplicate names; extraction keeps the
        // source layer's name even when several restored layers share it.
        if (String(copy.name) !== timings[index - 1].name) copy.name = timings[index - 1].name;
        stage = "timing-" + index;
        copy.startTime = timings[index - 1].start + delta;
        copy.inPoint = timings[index - 1].input + delta;
        copy.outPoint = timings[index - 1].output + delta;
        stage = "position-" + index;
        if (!timings[index - 1].parentIndex && (offsetX !== 0 || offsetY !== 0) && !shiftLayerPositionForCrop(copy, -offsetX, -offsetY)) {
          throw new Error("position-restore-failed");
        }
      }
      for (pairIndex = 0; pairIndex < pairs.length; pairIndex += 1) {
        stage = "parent-" + pairIndex;
        parentIndex = pairs[pairIndex].parentIndex;
        if (!parentIndex) continue;
        parentCopy = null;
        for (index = 0; index < pairs.length; index += 1) {
          if (pairs[index].sourceIndex === parentIndex) {
            parentCopy = resolveLayerReference(context.comp, pairs[index].copy);
            break;
          }
        }
        if (!parentCopy) throw new Error("parent-restore-failed");
        // Source children already store local transforms. Native .parent
        // compensates them again; setParentWithJump keeps those local values.
        copy = resolveLayerReference(context.comp, pairs[pairIndex].copy);
        if (!copy) throw new Error("copy-reference-lost");
        copy.setParentWithJump(parentCopy);
      }
      anchorReference = outerReference;
      stage = "order";
      for (index = 0; index < copies.length; index += 1) {
        copy = resolveLayerReference(context.comp, copies[index]);
        outer = resolveLayerReference(context.comp, anchorReference);
        if (!copy || !outer) throw new Error("order-reference-lost");
        if (Number(copy.index) === Number(outer.index)) throw new Error("order-self-reference");
        // A copied block may already be directly above the outer layer.
        // Only ask AE to move a layer when its order needs to change.
        if (Number(copy.index) !== Number(outer.index) - 1) {
          try { copy.moveBefore(outer); } catch (orderError) {
            throw new Error("order-move-failed: " + copy.index + " -> " + outer.index + "; " + String(orderError));
          }
        }
        anchorReference = copies[index];
      }
      stage = "selection";
      for (index = 0; index < copies.length; index += 1) {
        copy = resolveLayerReference(context.comp, copies[index]);
        if (!copy) throw new Error("selection-reference-lost");
        resolvedCopies.push(copy);
      }
      selectOnlyLayers(resolvedCopies, context.comp);
      stage = "remove-outer";
      outer = resolveLayerReference(context.comp, outerReference);
      if (!outer) throw new Error("outer-reference-lost");
      outer.remove();
      return { ok: true, createdLayers: copies.length, updatedLayers: 0, createdItems: 0 };
    } catch (error) {
      if (temporarySourceCopy) {
        try { temporarySourceCopy.remove(); } catch (sourceCopyRemovalError) { rollbackFailed = true; }
      }
      // Re-read the live collection. copyToComp may insert a layer and throw
      // before returning; stale handles must not leave untracked partials.
      for (index = context.comp.numLayers; index >= 1; index -= 1) {
        try {
          candidate = context.comp.layer(index);
          isOriginal = false;
          for (originalIndex = 0; originalIndex < originals.length; originalIndex += 1) {
            if (matchesLayerReference(candidate, originals[originalIndex])) {
              isOriginal = true;
              break;
            }
          }
          if (!isOriginal) candidate.remove();
        } catch (copyRemovalError) { rollbackFailed = true; }
      }
      try {
        outer = resolveLayerReference(context.comp, outerReference);
        if (!outer) rollbackFailed = true;
        else selectOnlyLayers([outer], context.comp);
      } catch (restoreError) { rollbackFailed = true; }
      return {
        ok: false,
        reason: "host-error",
        detail: rollbackFailed ? "unprecompose-rollback-failed" : "unprecompose-failed:" + stage,
        diagnostic: error && error.toString ? error.toString() : "copy-failed"
      };
    }
  }

  function createLightLayer(context, modifier) {
    var comp = context.comp;
    var center = [comp.width / 2, comp.height / 2, 0];
    var names = { none: "lightPoint", alt: "lightSpot", ctrl: "lightParallel", shift: "lightAmbient" };
    var layer;
    var position;
    var pointOfInterest;
    var lightTypes = {
      none: LightType.POINT,
      alt: LightType.SPOT,
      ctrl: LightType.PARALLEL,
      shift: LightType.AMBIENT
    };
    try {
      layer = comp.layers.addLight(uniqueLayerName(comp, getLayerDisplayName(names[modifier] || "lightPoint", context.languageId), null), [center[0], center[1]]);
      layer.lightType = lightTypes[modifier] || LightType.POINT;
      if (modifier !== "shift") {
        position = layerTransformProperty(layer, "ADBE Position");
        if (position) position.setValue(center);
      }
      if (modifier === "alt" || modifier === "ctrl") {
        pointOfInterest = layerTransformProperty(layer, "ADBE Anchor Point");
        if (pointOfInterest) pointOfInterest.setValue(center);
      }
      return finishCreatedLayer(layer, context);
    } catch (lightError) {
      try { if (layer) layer.remove(); } catch (lightRemovalError) {
        return { ok: false, reason: "host-error", detail: "light-rollback-failed", diagnostic: String(lightError) };
      }
      try { selectOnlyLayers(context.selection, comp); } catch (ignoreLightSelection) {}
      return { ok: false, reason: "host-error", detail: "light-create-failed", diagnostic: String(lightError) };
    }
  }

  function recordLayerOperationFailure(action, result, context) {
    if (!result || result.ok || (action !== "create-light" &&
        action !== "precompose-selected" && action !== "unprecompose-selected")) return;
    // Only this explicit user operation is recorded; no probe, no project
    // traversal, no names or paths from the open project.
    var file;
    try {
      if (typeof File !== "function" || typeof Folder !== "function") return;
      var folder = new Folder(Folder.userData.fsName + "/NYAWORKS");
      if (!folder.exists && !folder.create()) return;
      var report = {
        action: action, detail: result.detail || result.reason,
        nativeError: String(result.diagnostic || "").substring(0, 1000),
        aeVersion: String(app.version || ""),
        hostRevision: getHostRevision(),
        hostVersion: $.global.NYAWORKS.version,
        layersAfter: Number(context.comp.numLayers),
        selectionCount: context.selection.length
      };
      file = new File(folder.fsName + "/layer-operation-failure.json");
      file.encoding = "UTF-8";
      if (file.open("w")) { file.write(JSON.stringify(report)); file.close(); }
    } catch (ignoreDiagnosticFailure) {
      try { if (file) file.close(); } catch (ignoreDiagnosticClose) {}
    }
  }

  // Layer selection only touches Layer.selected. Compute the full set before writing.
  function selectionHasProperty(group, expression) {
    var p, i;
    for (i = 1; i <= group.numProperties; i++) {
      p = group.property(i);
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) {
        if (expression ? (p.canSetExpression && p.expressionEnabled) : p.numKeys > 0) return true;
      } else if (selectionHasProperty(p, expression)) return true;
    }
    return false;
  }

  function selectionMatches(layer, kind, comp, references) {
    var source, group, isFootage, isSolid;
    switch (kind) {
      case "all": case "clear": case "invert": return true;
      case "text": return layer.matchName === "ADBE Text Layer";
      case "shape": return layer.matchName === "ADBE Vector Layer";
      case "camera": return layer.matchName === "ADBE Camera Layer";
      case "light": return layer.matchName === "ADBE Light Layer";
      case "adjustment": return !!layer.adjustmentLayer && !layer.nullLayer;
      case "null": return !!layer.nullLayer;
      case "precomp": return layer.source instanceof CompItem && !layer.adjustmentLayer;
      case "source": return !!layer.source && !!references["s" + layer.source.id];
      case "label": return !!references["l" + layer.label];
      case "threeD": case "twoD":
        return layer.matchName !== "ADBE Camera Layer" && layer.matchName !== "ADBE Light Layer" &&
          layer.threeDLayer === (kind === "threeD");
      case "guide": return !!layer.guideLayer;
      case "solo": return !!layer.solo;
      case "hidden": return !layer.enabled;
      case "current": return layer.inPoint <= comp.time && comp.time < layer.outPoint;
      case "before": return layer.outPoint <= comp.time;
      case "after": return layer.inPoint > comp.time;
      case "work": return layer.inPoint < comp.workAreaStart + comp.workAreaDuration && layer.outPoint > comp.workAreaStart;
      case "root": return !layer.parent;
      case "keys": case "expression":
        if (selectionHasProperty(layer, kind === "expression")) return true;
        // Named groups are omitted from Layer.numProperties in AE.
        var groups = ["ADBE Transform Group", "ADBE Text Properties", "ADBE Root Vectors Group",
          "ADBE Camera Options Group", "ADBE Light Options Group", "ADBE Material Options Group",
          "ADBE Audio Group", "ADBE Layer Styles"];
        for (var g = 0; g < groups.length; g++) {
          group = layer.property(groups[g]);
          if (group && selectionHasProperty(group, kind === "expression")) return true;
        }
        group = layer.property("ADBE Time Remapping");
        return !!(group && layer.timeRemapEnabled && (kind === "keys" ? group.numKeys : group.expressionEnabled));
      case "mask": case "effect":
        group = layer.property(kind === "mask" ? "ADBE Mask Parade" : "ADBE Effect Parade");
        return !!group && group.numProperties > 0;
      case "blur": return !!layer.motionBlur;
      case "remap": return !!layer.timeRemapEnabled;
      case "collapse": return layer.source instanceof CompItem && !!layer.collapseTransformation;
      case "solid": case "video": case "image": case "audio":
        if (layer.nullLayer || layer.adjustmentLayer) return false;
        source = layer.source;
        isFootage = source instanceof FootageItem;
        if (!isFootage) return false;
        isSolid = source.mainSource instanceof SolidSource;
        if (kind === "solid") return isSolid;
        if (kind === "audio") return source.hasAudio && !source.hasVideo;
        return !isSolid && source.hasVideo && source.mainSource.isStill === (kind === "image");
    }
    return !!references["i" + layer.index];
  }

  function selectionReferences(layers, selected, kind) {
    var refs = {}, visited = {}, children = {}, queue = [], siblings = {}, i, layer, parent, id, list, j;
    for (i = 1; i < layers.length; i++) {
      layer = layers[i];
      parent = layer.parent;
      if (parent) {
        id = "i" + parent.index;
        if (!children[id]) children[id] = [];
        children[id].push(i);
      }
      if (!selected[i]) continue;
      if (kind === "label") refs["l" + layer.label] = true;
      if (kind === "source" && layer.source) refs["s" + layer.source.id] = true;
      if (kind === "siblings" && parent) siblings["i" + parent.index] = true;
      if (kind === "parent" && parent) refs["i" + parent.index] = true;
      if (kind === "children" || kind === "descendants") queue.push(i);
      if (kind === "ancestors" || kind === "family") {
        while (parent && !visited["i" + parent.index]) {
          layer = parent;
          visited["i" + layer.index] = true;
          if (kind === "ancestors") refs["i" + layer.index] = true;
          parent = layer.parent;
        }
        if (kind === "family" && !parent && !refs["i" + layer.index]) {
          refs["i" + layer.index] = true;
          queue.push(layer.index);
        }
      }
    }
    for (i = 0; i < queue.length; i++) {
      list = children["i" + queue[i]] || [];
      for (j = 0; j < list.length; j++) {
        id = "i" + list[j];
        if (refs[id]) continue;
        refs[id] = true;
        if (kind !== "children") queue.push(list[j]);
      }
    }
    if (kind === "siblings") {
      for (i = 1; i < layers.length; i++) {
        parent = layers[i].parent;
        if (parent && siblings["i" + parent.index] && !selected[i]) refs["i" + i] = true;
      }
    }
    return refs;
  }

  // Keep the reviewed objects in this host session. IDs alone can repeat across projects.
  // Modal tools retain their own review so a layer-page refresh does not invalidate a rename.
  var toolReview = null, toolSerial = 0;

  function layerSortType(layer) {
    if (layer.nullLayer) return 7;
    if (layer.adjustmentLayer) return 8;
    if (layer.matchName === "ADBE Text Layer") return 0;
    if (layer.matchName === "ADBE Vector Layer") return 1;
    if (layer.matchName === "ADBE Camera Layer") return 9;
    if (layer.matchName === "ADBE Light Layer") return 10;
    var source = layer.source;
    if (source instanceof CompItem) return 2;
    if (!source) return 11;
    if (source.mainSource instanceof SolidSource) return 6;
    if (!source.hasVideo && source.hasAudio) return 5;
    return source.mainSource && source.mainSource.isStill ? 3 : 4;
  }

  // Store permutations of selected row offsets on the host. Applying never re-rolls a shuffle.
  function layerSortKeys(layer) {
    var name = layer.name, source = layer.source, digits = name.match(/([0-9]+)[^0-9]*$/);
    return [name.toLowerCase(),layer.inPoint,layer.outPoint,layer.label,layerSortType(layer),null,
      digits ? digits[1].replace(/^0+(?=[0-9])/,"") : null,
      Math.round((layer.outPoint-layer.inPoint)*1000000),
      source && source.name ? source.name.toLowerCase() : null];
  }

  function layerSortOrders(keys) {
    var base = [], orders = [], i, j, temp, pick, random;
    function sorted(mode, descending) {
      var order = base.slice(0);
      order.sort(function(a,b) {
        var x = keys[a][mode], y = keys[b][mode], delta;
        if (x === y) return a-b;
        if (x === null || y === null) return x === null ? 1 : -1;
        // Compare digit strings without losing precision on long identifiers.
        delta = mode === 6 && x.length !== y.length ? x.length-y.length : (x < y ? -1 : 1);
        return descending ? -delta : delta;
      });
      return order;
    }
    for (i = 0; i < keys.length; i++) base.push(i);
    for (i = 0; i < keys[0].length; i++) {
      if (i !== 5) {
        orders.push([sorted(i,false),sorted(i,true)]);
        continue;
      }
      random = base.slice(0);
      for (j = random.length-1; j > 0; j--) {
        pick = Math.floor(Math.random()*(j+1));
        temp = random[j]; random[j] = random[pick]; random[pick] = temp;
      }
      for (j = 0; j < random.length && random[j] === j; j++) {}
      if (j === random.length) random.push(random.shift());
      orders.push([random]);
    }
    return orders;
  }

  function layerToolOrder(key, all, targets, value, reverse, sortOrder) {
    var i, j, k, temp, order = all.slice(0), sorted = targets.slice(0), rest = [];
    if (key === "moveUp" || key === "moveDown") {
      var step = key === "moveUp" ? 1 : -1;
      for (i = step > 0 ? 1 : order.length - 2; i >= 0 && i < order.length; i += step) {
        j = i - step;
        if (!order[i].selected || order[j].selected) continue;
        temp = order[j]; order[j] = order[i]; order[i] = temp;
      }
    } else if (key === "moveToLayer") {
      for (i = 0; i < all.length; i++) {
        if (all[i].selected) continue;
        if (all[i].index === value) k = rest.length + (reverse ? 1 : 0);
        rest.push(all[i]);
      }
      order = rest.slice(0,k).concat(targets,rest.slice(k));
    } else if (key === "toTop" || key === "toBottom") {
      for (i = 0; i < all.length; i++) if (!all[i].selected) rest.push(all[i]);
      order = key === "toTop" ? targets.concat(rest) : rest.concat(targets);
    } else {
      if (key === "reverseOrder") sorted.reverse();
      else for (i = 0; i < targets.length; i++) sorted[i] = targets[sortOrder[i]];
      for (k = 0; k < targets.length; k++) order[targets[k].index - 1] = sorted[k];
    }
    return order;
  }

  function runExclusiveSolo(comp, byLabel) {
    // Only Solo needs this shared state. Keep it across panel refreshes.
    var soloSessions = $.global.NYAWORKS_SOLO_SESSIONS || {};
    $.global.NYAWORKS_SOLO_SESSIONS = soloSessions;
    var slot = "comp" + comp.id, session = soloSessions[slot];
    var layers = [], labels = {}, active = [], wanted = [], changes = [];
    var i, layer, item, selected = 0, restoring = false, clearing = false;
    function live(ref) {
      try { return layers[ref.index - 1] === ref; } catch (removed) { return false; }
    }
    function setSolo(entry, next) {
      var target = entry.layer;
      try {
        if (entry.locked) target.locked = false;
        target.solo = next;
        if (target.solo !== next) throw new Error("solo-write");
      } finally {
        if (entry.locked) target.locked = true;
      }
    }
    for (i = 1; i <= comp.numLayers; i++) {
      layer = comp.layer(i);
      layers.push(layer);
      if (layer.solo) active.push(layer);
      if (layer.selected) {
        labels["label" + layer.label] = true;
        selected++;
      }
    }
    // A native Undo or manual Solo edit supersedes our snapshot. Reordering is safe.
    if (session && session.comp === comp) {
      var matched = 0, intact = true;
      for (i = 0; i < session.applied.length; i++) {
        layer = session.applied[i];
        if (!live(layer)) continue;
        if (!layer.solo) intact = false;
        matched++;
      }
      restoring = intact && matched === active.length;
    }
    if (restoring) {
      for (i = 0; i < session.before.length; i++) {
        layer = session.before[i];
        if (live(layer)) wanted[layer.index - 1] = true;
      }
    } else {
      delete soloSessions[slot];
      if (!selected) return JSON.stringify({ok:false,reason:"no-selected-layer"});
      clearing = true;
      for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        wanted[i] = byLabel ? !!labels["label" + layer.label] : !!layer.selected;
        if (wanted[i] !== layer.solo) clearing = false;
      }
    }
    var applied = [];
    for (i = 0; i < layers.length; i++) {
      layer = layers[i];
      var next = !clearing && !!wanted[i];
      if (next) applied.push(layer);
      if (layer.solo !== next) changes.push({layer:layer, locked:layer.locked, before:layer.solo, next:next});
    }
    if (changes.length) {
      app.beginUndoGroup("NYAWORKS soloLayers");
      try {
        for (i = 0; i < changes.length; i++) setSolo(changes[i], changes[i].next);
      } catch (error) {
        var rolledBack = true;
        for (; i >= 0; i--) {
          item = changes[i];
          try {
            if (item.layer.solo !== item.before || item.layer.locked !== item.locked) setSolo(item, item.before);
          } catch (rollbackError) { rolledBack = false; }
        }
        return JSON.stringify({ok:false,reason:rolledBack ? "host-error" : "partial"});
      } finally {
        app.endUndoGroup();
      }
    }
    if (restoring || clearing) delete soloSessions[slot];
    else soloSessions[slot] = {comp:comp, before:active, applied:applied};
    return JSON.stringify({ok:true, count:changes.length, soloCount:applied.length,
      soloMode:restoring ? "restored" : clearing ? "cleared" : "isolated"});
  }

  // Project navigation can fall back to the owning comp. Folder access requires a real source file.
  function navigateLayerSource(comp, targets, openFolder) {
    var project = app.project, seen = {}, sources = [], folder = null, skipped = 0;
    var i, source, file, previous, item, currentComp = false;
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    for (i = 0; i < targets.length; i++) {
      try { source = targets[i].source; } catch (noSourceProperty) { source = null; }
      if (openFolder) {
        if (!source || typeof source.id !== "number") { skipped++; continue; }
        file = source.file;
        if (!file || !file.exists || !file.parent || !file.parent.exists) { skipped++; continue; }
        if (folder && folder.fsName !== file.parent.fsName) return fail("multipleFolders");
        folder = file.parent;
        continue;
      }
      // AE-generated solids also back nulls and default adjustment layers.
      if (!source || typeof source.id !== "number" || targets[i].nullLayer ||
          (typeof SolidSource !== "undefined" && source.mainSource instanceof SolidSource)) {
        source = comp;
        currentComp = true;
      }
      if (seen["id" + source.id]) continue;
      seen["id" + source.id] = true;
      sources.push(source);
    }
    if (openFolder) {
      if (!folder) return fail("noSourceFolder");
      try {
        if (!folder.execute()) return fail("folderFailed");
      } catch (folderError) { return fail("folderFailed"); }
      return JSON.stringify({ok:true,count:1,skipped:skipped});
    }
    previous = project.selection;
    try {
      project.showWindow(true);
      for (i = 0; i < previous.length; i++) previous[i].selected = false;
      for (i = 0; i < sources.length; i++) {
        item = sources[i];
        item.selected = true;
        if (!item.selected) throw new Error("source-selection");
      }
    } catch (selectionError) {
      try {
        for (i = 0; i < sources.length; i++) sources[i].selected = false;
        for (i = 0; i < previous.length; i++) previous[i].selected = true;
      } catch (restoreError) { /* Project selection is best-effort. */ }
      return fail("sourceFailed");
    }
    return JSON.stringify({ok:true,count:sources.length,skipped:0,currentComp:currentComp});
  }

  // Out points are exclusive. Split starts a second segment at the playhead,
  // while trimming the end retains the frame under the playhead.
  function runLayerTiming(comp, targets, key, frames) {
    var fd = comp.frameDuration, epsilon = 0.000001, split = key === "splitLayer";
    var plans = [], skipped = 0, i, layer, start, end, entry, attempted = -1;
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    function changed(a,b) { return typeof a !== "number" || !isFinite(a) || Math.abs(a-b) > epsilon; }
    function setSpan(target, left, right) {
      // Extend first when the new interval is entirely beyond the old one.
      if (left >= target.outPoint - epsilon) target.outPoint = right;
      if (changed(target.inPoint,left)) target.inPoint = left;
      if (changed(target.outPoint,right)) target.outPoint = right;
      if (changed(target.inPoint,left) || changed(target.outPoint,right)) throw new Error("span-write");
    }
    function fitsSource(target, left, right) {
      if (left >= target.inPoint - epsilon && right <= target.outPoint + epsilon) return true;
      var source = target.source, stretch = typeof target.stretch === "number" ? target.stretch : 100;
      if (!source || target.timeRemapEnabled || (source.mainSource && source.mainSource.isStill) ||
          !(source.duration > 0)) return true;
      // Do not extend reversed footage using a forward source-time calculation.
      if (stretch <= 0) return false;
      return (left >= target.inPoint - epsilon || left >= target.startTime - epsilon) &&
        (right <= target.outPoint + epsilon || right <= target.startTime + source.duration * stretch / 100 + epsilon);
    }
    if (!(fd > 0) || !isFinite(fd)) return fail("timeSpan");
    for (i = 0; i < targets.length; i++) {
      layer = targets[i];
      start = layer.inPoint; end = layer.outPoint;
      if (split) {
        if (comp.time-start < fd-epsilon || end-comp.time < fd-epsilon) { skipped++; continue; }
        if (layerHasTrackMatteDependency(layer)) return fail("matte");
        end = comp.time;
      } else if (key === "trimIn") start = comp.time;
      else if (key === "trimOut") end = Math.min(comp.duration,comp.time + fd);
      else if (key === "matchWorkArea") {
        start = comp.workAreaStart;
        end = start + comp.workAreaDuration;
      } else if (key === "extendToStart" || key === "extendToEnd" || key === "extendBoth") {
        // Timeline endpoints are comp-relative even with a custom display start time.
        // Preserve handles outside the comp and never move the source or keyframes.
        if (key !== "extendToEnd") start = Math.min(start,0);
        if (key !== "extendToStart") end = Math.max(end,comp.duration);
      } else if (key === "setDuration") end = start + frames * fd;
      else return fail("invalid-selection");
      if (!isFinite(start) || !isFinite(end) || end-start < fd-epsilon ||
          Math.abs(start) > 10800 || Math.abs(end) > 10800) return fail("timeSpan");
      if (!changed(start,layer.inPoint) && !changed(end,layer.outPoint)) continue;
      if (!fitsSource(layer,start,end)) return fail("sourceRange");
      plans.push({layer:layer, beforeIn:layer.inPoint, beforeOut:layer.outPoint, start:start, end:end});
    }
    if (!plans.length) return split ? fail("splitPoint") : JSON.stringify({ok:true,count:0});
    app.beginUndoGroup("NYAWORKS " + key);
    try {
      for (i = 0; i < plans.length; i++) {
        entry = plans[i];
        attempted = i;
        if (split) {
          entry.copy = entry.layer.duplicate();
          setSpan(entry.copy,entry.end,entry.beforeOut);
        }
        setSpan(entry.layer,entry.start,entry.end);
      }
      if (split) {
        for (i = 0; i < plans.length; i++) {
          plans[i].layer.selected = false;
          plans[i].copy.selected = true;
        }
      }
      return JSON.stringify({ok:true,count:plans.length,skipped:skipped});
    } catch (error) {
      var restored = true;
      for (i = attempted; i >= 0; i--) {
        entry = plans[i];
        try { if (entry.copy) entry.copy.remove(); } catch (removeError) { restored = false; }
        try { setSpan(entry.layer,entry.beforeIn,entry.beforeOut); } catch (spanError) { restored = false; }
      }
      if (split) for (i = 0; i < targets.length; i++) {
        try { targets[i].selected = true; } catch (selectionError) { restored = false; }
      }
      return fail(restored ? "timeWrite" : "partial");
    } finally {
      app.endUndoGroup();
    }
  }

  function markerAt(prop, time) {
    if (!prop.numKeys) return 0;
    var index = prop.nearestKeyIndex(time);
    return Math.abs(prop.keyTime(index)-time) < 0.000001 ? index : 0;
  }

  function markerState(prop, time, fd) {
    var index = markerAt(prop,time), marker = index ? prop.keyValue(index) : null;
    return {index:index, count:prop.numKeys, comment:marker ? marker.comment : "",
      label:marker ? marker.label : 0, frames:marker ? marker.duration/fd : 0};
  }

  function reviewLayerMarkers(comp, targets, review, mode) {
    var i, prop, state, common;
    review.markerTime = comp.time;
    review.markerMode = mode;
    review.markers = [];
    for (i = 0; i < targets.length; i++) {
      prop = targets[i].property("ADBE Marker");
      if (!prop) return JSON.stringify({ok:false,reason:"unsupported-layer-type"});
      state = markerState(prop,comp.time,comp.frameDuration);
      review.markers.push(state);
      if (!i) common = {comment:state.comment,label:state.label,frames:Math.round(state.frames)};
      else {
        if (common.comment !== state.comment) common.comment = null;
        if (common.label !== state.label) common.label = null;
        if (common.frames !== Math.round(state.frames)) common.frames = null;
      }
    }
    return JSON.stringify({ok:true,key:"addMarker",mode:mode,token:review.token,compName:comp.name,
      rows:review.rows,common:common,sourceCount:review.markers[0].count});
  }

  // Edit only the requested fields. Batch modes always preserve existing keys.
  function writeLayerMarkers(comp, targets, operation, options, encodedName, review) {
    var fd = comp.frameDuration, time = comp.time, plans = [], skipped = 0, i, j, prop, source, index;
    var mode = operation, label = 0, frames = 0, step = 1, count = 1, comment = "";
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    if (review) {
      if (review.markerTime !== time || !review.markers) return fail("stale");
      // Optional start and zero-padding width follow the six legacy fields.
      var numbered = options.length === 8;
      if (options.length !== 6 && !numbered) return fail("invalid-selection");
      for (i = 0; i < options.length; i++) {
        if (typeof options[i] !== "number" || !isFinite(options[i]) || options[i] !== Math.floor(options[i])) return fail("invalid-selection");
      }
      mode = ["edit","interval","in","out","copy","copyIn"][options[0]];
      label = options[1]; frames = options[2]; step = options[3]; count = options[4];
      if (!mode || (mode === "edit" ? "edit" : "batch") !== review.markerMode ||
          label < -1 || label > 16 || frames < -1 || frames*fd > 10800 ||
          step < 1 || step*fd > 10800 || count < 1 || options[5] < 0 || options[5] > 1 ||
          (mode !== "edit" && (label < 0 || frames < 0 || options[5]))) return fail("invalid-selection");
      if (numbered && (mode !== "interval" || options[6] < 0 || options[7] < 1 ||
          options[7] > 6 || options[6] >= Math.pow(10,options[7]))) return fail("invalid-selection");
      comment = options[5] ? null : decodeURIComponent(encodedName);
      if (mode === "copy" || mode === "copyIn") {
        if (targets.length < 2) return fail("multi");
        source = targets[0].property("ADBE Marker");
        if (!source || !source.numKeys) return fail("noSourceMarkers");
      }
    }
    var total = source ? source.numKeys*(targets.length-1) :
      targets.length*(mode === "interval" ? count : 1);
    if (total > 5000) return fail("markerLimit");
    function plan(at, copied, ordinal) {
      if (!isFinite(at) || Math.abs(at)>10800) return false;
      var key = markerAt(prop,at);
      if (mode === "remove" ? !key : (mode !== "edit" && key)) { skipped++; return true; }
      var before = key ? prop.keyValue(key) : null;
      var next = null;
      if (mode !== "remove") {
        if (copied) next = copied;
        else {
          next = key ? prop.keyValue(key) : new MarkerValue("");
          if (numbered) {
            var suffix = String(options[6]+ordinal);
            while (suffix.length < options[7]) suffix = "0"+suffix;
            next.comment = comment+suffix;
          } else if (comment !== null) next.comment = comment;
          if (label >= 0) next.label = label;
          if (frames >= 0) next.duration = frames*fd;
          if (before && before.comment === next.comment && before.label === next.label &&
              Math.abs(before.duration-next.duration)<0.000001) return true;
        }
      }
      plans.push({prop:prop,at:key ? prop.keyTime(key) : at,before:before,next:next});
      return true;
    }
    for (i = 0; i < targets.length; i++) {
      prop = targets[i].property("ADBE Marker");
      if (!prop) return fail("unsupported-layer-type");
      if (review && JSON.stringify(markerState(prop,time,fd)) !== JSON.stringify(review.markers[i])) return fail("stale");
      if (source) {
        if (i) for (j = 1; j <= source.numKeys; j++) {
          var dest = source.keyTime(j);
          if (mode === "copyIn") {
            dest = targets[i].inPoint + (dest - targets[0].inPoint);
            if (dest < Math.max(0,targets[i].inPoint)-0.000001 ||
                dest >= Math.min(comp.duration,targets[i].outPoint)-0.000001) { skipped++; continue; }
          }
          if (!plan(dest,source.keyValue(j))) return fail("markerRange");
        }
      } else if (mode === "interval") {
        for (j = 0; j < count; j++) {
          var at = time + j*step*fd;
          if (at >= comp.duration-0.000001 || !plan(at,null,j)) return fail("markerRange");
        }
      } else if (!plan(mode === "in" ? targets[i].inPoint :
          mode === "out" ? Math.max(targets[i].inPoint,targets[i].outPoint-fd) : time,null)) return fail("markerRange");
    }
    if (plans.length) {
      app.beginUndoGroup("NYAWORKS markers");
      try {
        for (i = 0; i < plans.length; i++) {
          var entry = plans[i];
          if (entry.next) entry.prop.setValueAtTime(entry.at,entry.next);
          else entry.prop.removeKey(markerAt(entry.prop,entry.at));
          if (!!markerAt(entry.prop,entry.at) !== !!entry.next) throw new Error("marker-write");
        }
      } catch (writeError) {
        var restored = true;
        for (; i >= 0; i--) {
          try {
            entry = plans[i];
            index = markerAt(entry.prop,entry.at);
            if (entry.before) entry.prop.setValueAtTime(entry.at,entry.before);
            else if (index) entry.prop.removeKey(index);
          } catch (restoreError) { restored = false; }
        }
        return fail(restored ? "host-error" : "partial");
      } finally { app.endUndoGroup(); }
    }
    return JSON.stringify({ok:true,count:plans.length,skipped:skipped,markerMode:mode});
  }

  // Only generated control names occur in expressions. Layer Control follows AE layer identity.
  function connectionExpression(a, b, style) {
    var geometry = "createPath([a,b],[],[],false);";
    if (style === 1) geometry = "var x=(a[0]+b[0])/2;\ncreatePath([a,[x,a[1]],[x,b[1]],b],[],[],false);";
    if (style === 2) geometry = "var dx=b[0]-a[0],dy=b[1]-a[1];\n" +
      "createPath([a,b],[[0,0],[-dx/3-dy/4,-dy/3+dx/4]],[[dx/3-dy/4,dy/3+dx/4],[0,0]],false);";
    return "function endpoint(n){\n" +
      "  try {\n" +
      "    var l=thisLayer.effect(n)(1);\n" +
      "    if(!l || l.index===thisLayer.index) return null;\n" +
      "    var p=l.toComp(l.anchorPoint);\n" +
      "    var q=thisLayer.fromComp([p[0],p[1]]);\n" +
      "    return isFinite(q[0]) && isFinite(q[1]) ? [q[0],q[1]] : null;\n" +
      "  } catch(e){return null;}\n}\n" +
      'var a=endpoint("'+a+'"),b=endpoint("'+b+'");\n' +
      "if(a && b){\n"+geometry+"\n}else{createPath([[0,0],[0,0]],[],[],false);}";
  }

  function validConnectionSpec(spec, language) {
    var i;
    if (!isSupportedTextEditorLanguage(language) || Object.prototype.toString.call(spec) !== "[object Array]" ||
        spec.length !== 7) return false;
    for (i=0; i<7; i++) {
      if (typeof spec[i] !== "number" || !isFinite(spec[i]) || spec[i]<0 ||
          (i<4 && spec[i] !== Math.floor(spec[i])) || (i>=4 && spec[i]>1000)) return false;
    }
    return spec[0]<=2 && spec[1]<=2 && spec[3]<=16777215 && spec[4]>=0.1 &&
      ((spec[5]===0 && spec[6]===0) || (spec[5]>=0.1 && spec[6]>=0.1));
  }

  function createLayerConnections(comp, targets, spec, language) {
    var names = {
      "zh-CN":["图层连线","端点","连线"], "zh-TW":["圖層連線","端點","連線"],
      en:["Layer connections","Endpoint","Line"], ja:["レイヤー接続","端点","接続線"],
      ko:["레이어 연결","끝점","연결선"]
    }[language];
    var mode=spec[0], style=spec[1], center=spec[2], rgb=spec[3], n=targets.length;
    var i, source, control, root, group, contents, stroke, dashes, path, node, shape;
    var started=false, cleaned=true, refs=[], edges=[], indexes=[];
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    if (center>=n || (mode===2 && n<3)) return fail("invalid-selection");
    for (i=0; i<n; i++) {
      source=targets[i];
      if (source.matchName==="ADBE Camera Layer" || source.matchName==="ADBE Light Layer" ||
          !layerTransformProperty(source,"ADBE Anchor Point")) return fail("connectionAnchor");
      if (mode===1) {
        if (i!==center) edges.push([center,i]);
      } else if (i>0) edges.push([i-1,i]);
    }
    if (mode===2) edges.push([n-1,0]);
    try {
      app.beginUndoGroup("NYAWORKS · "+names[0]);
      started=true;
      shape=comp.layers.addShape();
      shape.name="Nya "+names[0];
      shape.startTime=0;
      shape.inPoint=0;
      shape.outPoint=comp.duration;
      // addShape changes all original layer indices. Bind only after insertion.
      for (i=0; i<n; i++) {
        control=shape.property("ADBE Effect Parade").addProperty("ADBE Layer Control");
        control.name=names[1]+" "+(i+1);
        control.property(1).setValue(targets[i].index);
        refs.push(control.name);
      }
      root=shape.property("ADBE Root Vectors Group");
      group=root.addProperty("ADBE Vector Group");
      group.name=names[0];
      contents=group.property("ADBE Vectors Group");
      for (i=0; i<edges.length; i++) {
        node=contents.addProperty("ADBE Vector Shape - Group");
        node.name=names[2]+" "+(edges[i][0]+1)+" → "+(edges[i][1]+1);
        indexes.push(node.propertyIndex);
      }
      stroke=contents.addProperty("ADBE Vector Graphic - Stroke");
      stroke.property("ADBE Vector Stroke Color").setValue([((rgb>>16)&255)/255,((rgb>>8)&255)/255,(rgb&255)/255,1]);
      stroke.property("ADBE Vector Stroke Width").setValue(spec[4]);
      stroke.property("ADBE Vector Stroke Opacity").setValue(100);
      if (spec[5]>0) {
        dashes=stroke.property("ADBE Vector Stroke Dashes");
        dashes.addProperty("ADBE Vector Stroke Dash 1");
        dashes.addProperty("ADBE Vector Stroke Gap 1");
        dashes.property("ADBE Vector Stroke Dash 1").setValue(spec[5]);
        dashes.property("ADBE Vector Stroke Gap 1").setValue(spec[6]);
      }
      // Resolve indexed paths again after adding the shared stroke.
      for (i=0; i<edges.length; i++) {
        path=contents.property(indexes[i]).property("ADBE Vector Shape");
        path.expression=connectionExpression(refs[edges[i][0]],refs[edges[i][1]],style);
        if (!path.expressionEnabled || path.expressionError) throw new Error("connection-expression");
      }
      for (i=0; i<n; i++) targets[i].selected=false;
      shape.selected=true;
      return JSON.stringify({ok:true,count:edges.length});
    } catch (error) {
      if (shape) {
        try { shape.remove(); } catch (cleanupError) { cleaned=false; }
      }
      for (i=0; i<n; i++) {
        try { targets[i].selected=true; } catch (selectionError) { cleaned=false; }
      }
      return fail(cleaned ? "connectionFailed" : "partial");
    } finally {
      if (started) app.endUndoGroup();
    }
  }

  function validMirrorSpec(spec, language) {
    return isSupportedTextEditorLanguage(language) && Object.prototype.toString.call(spec)==="[object Array]" &&
      (spec.length===3 || (spec.length===4 && typeof spec[3]==="number" && isFinite(spec[3]) &&
        Math.abs(spec[3])<=30000 && Math.round(spec[3]*100)/100===spec[3])) &&
      (spec[0]===0 || spec[0]===1) && (spec[1]===0 || spec[1]===1) &&
      typeof spec[2]==="number" && isFinite(spec[2]) && spec[2]>=-1 && Math.floor(spec[2])===spec[2];
  }

  function mirrorPositionProperties(layer) {
    var p=layerTransformProperty(layer,"ADBE Position");
    return p.dimensionsSeparated ? [p.getSeparationFollower(0),p.getSeparationFollower(1)] : [p];
  }

  function mirrorValue(prop, time) { return prop.valueAtTime(time,false); }

  // Evaluate the actual parent chain in comp space before changing the layer stack.
  function mirrorAnchor(layer, time) {
    var p=[0,0], first=true, props, pos, anchor, scale, angle, x, y;
    while (layer) {
      props=mirrorPositionProperties(layer);
      pos=props.length===1 ? mirrorValue(props[0],time) : [mirrorValue(props[0],time),mirrorValue(props[1],time)];
      if (first) { p=[pos[0],pos[1]]; first=false; }
      else {
        anchor=mirrorValue(layerTransformProperty(layer,"ADBE Anchor Point"),time);
        scale=mirrorValue(layerTransformProperty(layer,"ADBE Scale"),time);
        angle=mirrorValue(layerTransformProperty(layer,"ADBE Rotate Z"),time)*Math.PI/180;
        x=(p[0]-anchor[0])*scale[0]/100; y=(p[1]-anchor[1])*scale[1]/100;
        p=[pos[0]+x*Math.cos(angle)-y*Math.sin(angle),pos[1]+x*Math.sin(angle)+y*Math.cos(angle)];
      }
      layer=layer.parent;
    }
    return p;
  }

  function mirrorControl(layer, source, label, created) {
    var effects=layer.property("ADBE Effect Parade"), name="Nya "+label, i=1, control;
    while (effects.property(name)) name="Nya "+label+" "+(++i);
    control=effects.addProperty("ADBE Layer Control");
    if (created) created.push(control);
    control.name=name;
    control.property(1).setValue(source.index);
    return 'thisLayer.effect("'+name+'")(1)';
  }

  function wrappedExpression(body) {
    return "var result=value;\ntry {\n"+body+"\n} catch (err) {result=value;}\nresult;";
  }

  function mirrorExpression(prop, body) {
    if (!prop || prop.canSetExpression===false) throw new Error("mirror-property");
    prop.expression=wrappedExpression(body);
    if (!prop.expressionEnabled || prop.expressionError) throw new Error("mirror-expression");
  }

  function mirrorAxisCode(layer, reference, axis, label, offset) {
    var shift=offset ? "axis+=("+offset+");\n" : "";
    if (!reference) return "var axis=thisComp."+(axis===0?"width":"height")+"/2;\n"+shift;
    return "var ref="+mirrorControl(layer,reference,label)+";\nvar axis=ref.toComp(ref.anchorPoint)["+axis+"];\n"+shift;
  }

  function mirrorWritePosition(layer, point) {
    var props=mirrorPositionProperties(layer);
    if (props.length===1) props[0].setValue(point);
    else { props[0].setValue(point[0]); props[1].setValue(point[1]); }
  }

  function mirrorLinkTransform(layer, original, names, reflected, axis, reference, offset) {
    var source=mirrorControl(layer,original,names[1]);
    var axisCode=reflected ? mirrorAxisCode(layer,reference,axis,names[2],offset) : "";
    var prefix="var src="+source+";\nif(src && src.index!==thisLayer.index){\n";
    var props=mirrorPositionProperties(layer), i;
    var position="var p=src.transform.position;\n"+axisCode;
    if (reflected) position+="p=["+(axis===0?"2*axis-p[0],p[1]":"p[0],2*axis-p[1]")+"];\n";
    for (i=0;i<props.length;i++) mirrorExpression(props[i],prefix+position+"result=p"+(props.length===1?"":"["+i+"]")+";\n}");
    mirrorExpression(layerTransformProperty(layer,"ADBE Anchor Point"),prefix+"result=src.transform.anchorPoint;\n}");
    mirrorExpression(layerTransformProperty(layer,"ADBE Scale"),prefix+"result=src.transform.scale;\n"+
      (reflected?"result="+(axis===0?"[-result[0],result[1]]":"[result[0],-result[1]]")+";\n":"")+"}");
    mirrorExpression(layerTransformProperty(layer,"ADBE Rotate Z"),prefix+"result="+(reflected?"-":"")+"src.transform.rotation;\n}");
    mirrorExpression(layerTransformProperty(layer,"ADBE Opacity"),prefix+"result=src.transform.opacity;\n}");
  }

  function createLayerMirrors(comp,targets,spec,language) {
    var names={
      "zh-CN":["镜像","镜像源","镜像参考","镜像轴","联动镜像","父级"],
      "zh-TW":["鏡像","鏡像來源","鏡像參考","鏡像軸","連動鏡像","父層"],
      en:["Mirror","Mirror source","Mirror reference","Mirror axis","Linked mirror","Parent"],
      ja:["ミラー","ミラー元","ミラー基準","ミラー軸","連動ミラー","親"],
      ko:["미러","미러 원본","미러 기준","미러 축","연동 미러","부모"]
    }[language];
    var offset=spec.length===4 ? spec[3] : 0;
    var axis=spec[0], linked=spec[1]===1, reference=spec[2]===-1?null:targets[spec[2]];
    var sources=[], copies=[], generated=[], parents=[], proxies=[], rig=null, useRig=false;
    var i, j, original, copy, node, props, point, pivot, position, code, started=false, cleaned=true;
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    function find(list, target) { for (var k=0;k<list.length;k++) if (list[k]===target) return k; return -1; }
    function emptyTransform(name) {
      var layer=comp.layers.addShape();
      generated.push(layer); layer.name=name; layer.enabled=false; layer.shy=true;
      layer.startTime=0; layer.inPoint=0; layer.outPoint=comp.duration;
      return layer;
    }
    function parentFor(layer) {
      if (!layer) return rig;
      var k=find(sources,layer);
      if (k!==-1) return copies[k];
      k=find(parents,layer);
      return k===-1 ? rig : proxies[k];
    }
    if (spec[2]>=targets.length || (reference && targets.length<2)) return fail("invalid-selection");
    for (i=0;i<targets.length;i++) {
      original=targets[i];
      for (node=original;node;node=node.parent) {
        if (node.threeDLayer || node.matchName==="ADBE Camera Layer" || node.matchName==="ADBE Light Layer" ||
            !layerTransformProperty(node,"ADBE Anchor Point") ||
            (typeof AutoOrientType!=="undefined" && node.autoOrient!==undefined &&
             node.autoOrient!==AutoOrientType.NO_AUTO_ORIENT)) return fail("mirror2D");
      }
      if (original===reference) continue;
      if (layerHasTrackMatteDependency(original)) return fail("matte");
      if (original.adjustmentLayer || original.hasVideo===false) return fail("mirror2D");
      sources.push(original);
      if (original.parent) useRig=true;
      if (!linked) {
        props=mirrorPositionProperties(original);
        props.push(layerTransformProperty(original,"ADBE Scale"),layerTransformProperty(original,"ADBE Rotate Z"));
        for (j=0;j<props.length;j++) {
          if (props[j].expressionEnabled) return fail("mirrorExpression");
          if (props[j].numKeys>0) useRig=true;
        }
      }
    }
    if (!sources.length) return fail("multi");
    if (!linked) {
      pivot=(reference ? mirrorAnchor(reference,comp.time)[axis] : (axis===0?comp.width:comp.height)/2)+offset;
      if (!isFinite(pivot)) return fail("mirror2D");
    }
    if (useRig) for (i=0;i<sources.length;i++) {
      for (node=sources[i].parent;node;node=node.parent)
        if (find(sources,node)===-1 && find(parents,node)===-1) parents.push(node);
    }
    // Reverse ancestry so each hidden proxy's own parent proxy already exists.
    parents.reverse();
    try {
      app.beginUndoGroup("NYAWORKS · "+names[linked?4:0]); started=true;
      for (i=0;i<sources.length;i++) {
        original=sources[i];copy=original.duplicate();
        generated.push(copy);copies.push(copy);
        copy.name=original.name+" · "+names[linked?4:0];
        if (copy.hasAudio && copy.audioEnabled) copy.audioEnabled=false;
      }
      if (useRig) {
        rig=emptyTransform("Nya "+names[3]);
        layerTransformProperty(rig,"ADBE Anchor Point").setValue([0,0]);
        layerTransformProperty(rig,"ADBE Scale").setValue(axis===0?[-100,100]:[100,-100]);
        position=layerTransformProperty(rig,"ADBE Position");
        if (position.dimensionsSeparated) position.dimensionsSeparated=false;
        if (linked) {
          code=mirrorAxisCode(rig,reference,axis,names[2],offset);
          mirrorExpression(position,code+"result="+(axis===0?"[2*axis,0]":"[0,2*axis]")+";");
        } else mirrorWritePosition(rig,axis===0?[2*pivot,0]:[0,2*pivot]);
        for (i=0;i<parents.length;i++) proxies.push(emptyTransform("Nya "+names[5]+" · "+parents[i].name));
        for (i=0;i<parents.length;i++) {
          proxies[i].setParentWithJump(parentFor(parents[i].parent));
          mirrorLinkTransform(proxies[i],parents[i],names,false,axis,null);
        }
      }
      for (i=0;i<sources.length;i++) {
        original=sources[i];copy=copies[i];
        if (useRig) copy.setParentWithJump(parentFor(original.parent));
        if (linked) mirrorLinkTransform(copy,original,names,!useRig,axis,reference,offset);
        else if (!useRig) {
          props=mirrorPositionProperties(original);
          point=props.length===1?props[0].value.slice(0):[props[0].value,props[1].value];
          point[axis]=2*pivot-point[axis];
          mirrorWritePosition(copy,point);
          var scale=layerTransformProperty(copy,"ADBE Scale").value.slice(0);
          scale[axis]=-scale[axis];
          layerTransformProperty(copy,"ADBE Scale").setValue(scale);
          var rotation=layerTransformProperty(copy,"ADBE Rotate Z");
          rotation.setValue(-rotation.value);
        }
      }
      for (i=0;i<targets.length;i++) targets[i].selected=false;
      for (i=0;i<generated.length;i++) generated[i].selected=false;
      for (i=0;i<copies.length;i++) copies[i].selected=true;
      return JSON.stringify({ok:true,count:copies.length,linked:linked,helpers:generated.length-copies.length});
    } catch (error) {
      for (i=generated.length-1;i>=0;i--) try { generated[i].remove(); } catch (removeError) { cleaned=false; }
      for (i=0;i<targets.length;i++) try { targets[i].selected=true; } catch (selectError) { cleaned=false; }
      return fail(cleaned?"mirrorFailed":"partial");
    } finally { if (started) app.endUndoGroup(); }
  }

  // Map all four source corners through the 2D hierarchy. toComp/fromComp
  // belong to the expression engine and aren't required on JSX layer objects.
  function distributionBounds(layer, time, axis) {
    var r=readLayerBounds(layer,time), points, i, a=Infinity, b=-Infinity;
    if (!r || r.width<0 || r.height<0 || !(r.width || r.height)) return null;
    points=cropHierarchyCompPoints(layer,[
      [r.left,r.top],[r.left+r.width,r.top],
      [r.left+r.width,r.top+r.height],[r.left,r.top+r.height]
    ],time);
    if (!points) return null;
    for (i=0;i<points.length;i++) {
      a=Math.min(a,points[i][axis]);
      b=Math.max(b,points[i][axis]);
    }
    return isFinite(a) && isFinite(b) ? {start:a,extent:b-a} : null;
  }

  // Invert the parent's two basis vectors, excluding translation.
  function distributionStep(parent, time, axis) {
    if (!parent) return axis===0 ? [1,0] : [0,1];
    var basis=cropHierarchyCompPoints(parent,[[0,0],[1,0],[0,1]],time);
    if (!basis) return null;
    var a=basis[1][0]-basis[0][0], b=basis[1][1]-basis[0][1];
    var c=basis[2][0]-basis[0][0], d=basis[2][1]-basis[0][1], det=a*d-b*c;
    if (!isFinite(det) || Math.abs(det)<1e-10) return null;
    return axis===0 ? [d/det,-b/det] : [-c/det,a/det];
  }

  function validLayoutSpec(key,s) {
    if (Object.prototype.toString.call(s)!=="[object Array]" || s.length!==(key==="distributeLayers"?3:4)) return false;
    for (var i=0;i<s.length;i++) if (typeof s[i]!=="number" || !isFinite(s[i])) return false;
    if (key==="distributeLayers") return (s[0]===0 || s[0]===1) && (s[1]===0 || s[1]===1) && Math.abs(s[2])<=10000;
    if (s[3]!==0 && s[3]!==1) return false;
    if (key==="gridLayers") return s[0]>=1 && s[0]===Math.floor(s[0]) && Math.abs(s[1])<=10000 && Math.abs(s[2])<=10000;
    return s[0]>0 && s[0]<=100000 && Math.abs(s[1])<=360 && s[2]!==0 && Math.abs(s[2])<=360;
  }

  // Positions are comp-space centers of transformed source rectangles, independent of anchor placement.
  function layoutRect(layer,time) {
    var x=distributionBounds(layer,time,0), y=distributionBounds(layer,time,1);
    if (!x || !y) return null;
    return {x:x.start+x.extent/2,y:y.start+y.extent/2,w:x.extent,h:y.extent};
  }

  function planLayout(items,comp,s,grid) {
    var i,x=comp.width/2,y=comp.height/2,w=0,h=0,cols=s[0],angle;
    if (grid) {
      for (i=0;i<items.length;i++) {
        w=Math.max(w,items[i].rect.w);
        h=Math.max(h,items[i].rect.h);
      }
      w+=s[1]; h+=s[2];
      x=s[3] ? x-(cols-1)*w/2 : items[0].rect.x;
      y=s[3] ? y-(Math.ceil(items.length/cols)-1)*h/2 : items[0].rect.y;
    }
    for (i=0;i<items.length;i++) {
      if (grid) {
        items[i].x=x+(i%cols)*w;
        items[i].y=y+Math.floor(i/cols)*h;
      } else {
        // A partial arc includes both endpoints. On a full circle the final slot would duplicate the first.
        angle=(s[1]+s[2]*i/(Math.abs(s[2])===360 ? items.length : items.length-1))*Math.PI/180;
        items[i].x=x+s[0]*Math.sin(angle);
        items[i].y=y-s[0]*Math.cos(angle);
        items[i].angle=angle;
      }
      if (!isFinite(items[i].x) || !isFinite(items[i].y)) return false;
    }
    return true;
  }

  function applyLayerDistribution(comp,targets,spec,language,key) {
    var layout=key!=="distributeLayers", face=key==="radialLayers" && spec[3]===1;
    var sx,sy,dx,dy,rot,scale,turn;
    var axis=spec[0], fixed=spec[1]===1, items=[], writes=[], started=false, restored=true;
    var i,j,k,layer,rect,props,node,depth,step,total=0,gap,cursor,item,delta,offset,p,old,next;
    var title={"zh-CN":"空间分布","zh-TW":"空間分佈",en:"Distribute layers",ja:"レイヤー分布",ko:"레이어 분배"};
    if (key==="gridLayers") title={"zh-CN":"网格排列","zh-TW":"網格排列",en:"Grid layout",ja:"グリッド配置",ko:"격자 배치"};
    if (key==="radialLayers") title={"zh-CN":"环形排列","zh-TW":"環形排列",en:"Radial layout",ja:"円形配置",ko:"원형 배치"};
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    function write(change,value) {
      if (change.key) change.prop.setValueAtKey(change.key,value);
      else change.prop.setValue(value);
    }
    function update(property,index,before,after) {
      if (!started) { app.beginUndoGroup("NYAWORKS · "+title[language]); started=true; }
      var change={prop:property,key:index,old:before};
      writes.push(change);
      write(change,after);
    }
    try {
      if (!layout && !fixed && targets.length<3) return fail("distributionMulti");
      for (i=0;i<targets.length;i++) {
        layer=targets[i];
        if (layer.adjustmentLayer || layer.nullLayer || layer.hasVideo===false ||
            layer.matchName==="ADBE Camera Layer" || layer.matchName==="ADBE Light Layer") return fail("distribution2D");
        depth=0;
        for (node=layer;node;node=node.parent) {
          if (node.threeDLayer || (typeof AutoOrientType!=="undefined" && node.autoOrient!==undefined &&
              node.autoOrient!==AutoOrientType.NO_AUTO_ORIENT)) return fail("distribution2D");
          depth++;
        }
        props=mirrorPositionProperties(layer);
        for (j=0;j<props.length;j++) if (!props[j] || props[j].expressionEnabled) return fail("distributionExpression");
        if (layout) {
          rect=layoutRect(layer,comp.time);
          if (!rect || !distributionStep(layer.parent,comp.time,0)) return fail("distributionBounds");
          rot=face ? layerTransformProperty(layer,"ADBE Rotate Z") : null;
          if (face && (!rot || rot.expressionEnabled)) return fail("rotationBlocked");
          items.push({layer:layer,props:props,depth:depth,rect:rect,rotation:rot});
          continue;
        }
        rect=distributionBounds(layer,comp.time,axis);
        step=distributionStep(layer.parent,comp.time,axis);
        if (!rect || !step) return fail("distributionBounds");
        items.push({layer:layer,props:props,depth:depth,step:step,start:rect.start,extent:rect.extent});
        total+=rect.extent;
      }
      if (layout) {
        if (!planLayout(items,comp,spec,key==="gridLayers")) return fail("distributionBounds");
      } else {
        items.sort(function(a,b){ return a.start-b.start || a.layer.index-b.layer.index; });
        cursor=items[0].start;
        item=items[items.length-1];
        gap=fixed ? spec[2] : (item.start+item.extent-cursor-total)/(items.length-1);
        for (i=0;i<items.length;i++) {
          items[i].target=cursor;
          cursor+=items[i].extent+gap;
        }
      }
      // Re-measure children after moving a selected ancestor.
      items.sort(function(a,b){ return a.depth-b.depth || a.layer.index-b.layer.index; });
      for (i=0;i<items.length;i++) {
        item=items[i];
        if (layout) {
          sx=distributionStep(item.layer.parent,comp.time,0);
          sy=distributionStep(item.layer.parent,comp.time,1);
          if (!sx || !sy) throw new Error("layout-parent");
          if (face) {
            // Map the outward direction into parent space, including mirrored/nonuniform parents.
            dx=Math.sin(item.angle); dy=-Math.cos(item.angle);
            scale=creationPropertyValueAtTime(layerTransformProperty(item.layer,"ADBE Scale"),comp.time);
            p=item.rotation;
            turn=Math.atan2(dx*sx[0]+dy*sy[0],-dx*sx[1]-dy*sy[1])*180/Math.PI +
              (scale[1]<0?180:0) - creationPropertyValueAtTime(p,comp.time);
            turn-=360*Math.round(turn/360);
            if (!isFinite(turn)) throw new Error("layout-rotation");
            if (Math.abs(turn)>0.000001) {
              for (k=p.numKeys?1:0;k<=(p.numKeys||0);k++) {
                old=k ? p.keyValue(k) : p.value;
                update(p,k,old,old+turn);
              }
            }
          }
          rect=layoutRect(item.layer,comp.time);
          dx=item.x-rect.x; dy=item.y-rect.y;
          if (Math.abs(dx)<0.000001 && Math.abs(dy)<0.000001) continue;
          offset=[dx*sx[0]+dy*sy[0],dx*sx[1]+dy*sy[1]];
        } else {
          delta=item.target-distributionBounds(item.layer,comp.time,axis).start;
          if (Math.abs(delta)<0.000001) continue;
          offset=[delta*item.step[0],delta*item.step[1]];
        }
        if (!isFinite(offset[0]) || !isFinite(offset[1])) throw new Error("distribution-delta");
        for (j=0;j<item.props.length;j++) {
          p=item.props[j];
          if (item.props.length===2 && Math.abs(offset[j])<1e-8) continue;
          for (k=p.numKeys?1:0;k<=p.numKeys;k++) {
            old=k ? p.keyValue(k) : p.value;
            if (item.props.length===1) {
              next=old.slice(0);
              next[0]+=offset[0]; next[1]+=offset[1];
            } else next=old+offset[j];
            update(p,k,old,next);
          }
        }
      }
      for (i=0;i<items.length;i++) {
        if (layout) {
          rect=layoutRect(items[i].layer,comp.time);
          if (!rect || Math.abs(rect.x-items[i].x)>0.01 || Math.abs(rect.y-items[i].y)>0.01) throw new Error("layout-write");
          continue;
        }
        rect=distributionBounds(items[i].layer,comp.time,axis);
        if (!rect || Math.abs(rect.start-items[i].target)>0.01) throw new Error("distribution-write");
      }
      return JSON.stringify({ok:true,count:writes.length?targets.length:0});
    } catch (error) {
      for (i=writes.length-1;i>=0;i--) {
        try { write(writes[i],writes[i].old); } catch (restoreError) { restored=false; }
      }
      return fail(restored?"distributionFailed":"partial");
    } finally { if (started) app.endUndoGroup(); }
  }

  // In-memory clipboard. A paste uses frozen values, a link uses the original layer identity.
  var propertyClipboard = null;
  var propertyNames = ["ADBE Anchor Point","ADBE Position","ADBE Scale","ADBE Rotate Z","ADBE Opacity"];
  var expressionNames = ["anchorPoint","position","scale","rotation","opacity"];

  function propertyLayer(layer) {
    return layer && !layer.threeDLayer && layer.hasVideo !== false &&
      layer.matchName !== "ADBE Camera Layer" && layer.matchName !== "ADBE Light Layer";
  }

  function transferProperty(layer, index) {
    var prop=layerTransformProperty(layer,propertyNames[index]);
    return prop && !(index===1 && prop.dimensionsSeparated) ? prop : null;
  }

  function readTransformValues(layer,time) {
    var values=[], selected=0, i, prop, v;
    for (i=0;i<propertyNames.length;i++) {
      prop=transferProperty(layer,i);
      v=null;
      if (prop) {
        try {
          v=prop.valueAtTime(time,false);
          if (i<3) v=isFinite(v[0]) && isFinite(v[1]) ? [v[0],v[1]] : null;
          else if (typeof v!=="number" || !isFinite(v)) v=null;
          if (v!==null && prop.selected) selected|=1<<i;
        } catch (unavailable) { v=null; }
      }
      values.push(v);
    }
    return {values:values,selectedMask:selected};
  }

  function linkedTransformBody(ref,index) {
    return "var src="+ref+";\nif(src && src.index!==thisLayer.index) result=src.transform."+expressionNames[index]+";";
  }

  // Match the exact expression shipped in 0.1.10, including the numbered control name.
  // Leave effects in place: other properties or user expressions may still use them.
  function isPropertyLink(prop,index) {
    if (!prop.expressionEnabled || !prop.expression || prop.expressionError) return false;
    var text=prop.expression.replace(/\r\n?/g,"\n");
    var ref=text.match(/thisLayer\.effect\("Nya Property Source(?: [0-9]+)?"\)\(1\)/);
    return !!ref && text===wrappedExpression(linkedTransformBody(ref[0],index));
  }

  function resetTransformValue(comp,layer,index) {
    if (index===0) {
      if (layer.nullLayer || layer.matchName==="ADBE Text Layer" || layer.matchName==="ADBE Vector Layer") return [0,0];
      return isFinite(layer.width) && isFinite(layer.height) ? [layer.width/2,layer.height/2] : null;
    }
    if (index===1) return layer.parent ? [0,0] : [comp.width/2,comp.height/2];
    if (index===2) return [100,100];
    return index===3 ? 0 : 100;
  }

  // Collect every before/after pair before writing. A protected property on either
  // side disables that entire field, while unlink only operates on recognized links.
  function planPropertyEdit(key,comp,layers) {
    var unlink=key==="unlinkProperties", swap=key==="swapProperties";
    var rows=[], counts=[0,0,0,0,0], available=0, selected=0, mixed=0;
    var i,j,layer,snapshot,prop,entry,row,first,display;
    for (i=0;i<layers.length;i++) {
      layer=layers[i];
      if (!propertyLayer(layer)) return {reason:"propertyUnsupported"};
      snapshot=readTransformValues(layer,comp.time);
      selected|=snapshot.selectedMask;
      row=[];
      for (j=0;j<propertyNames.length;j++) {
        prop=transferProperty(layer,j);
        entry=null;
        if (prop && snapshot.values[j]!==null && !prop.numKeys &&
            (unlink ? isPropertyLink(prop,j) : !prop.expressionEnabled && !prop.expression)) {
          entry={before:snapshot.values[j],expression:unlink ? prop.expression : "",
            next:unlink || swap ? snapshot.values[j] : resetTransformValue(comp,layer,j)};
          if (entry.next===null) entry=null;
        }
        if (entry) counts[j]++;
        row.push(entry);
      }
      rows.push(row);
    }
    var values=[],other=[];
    for (j=0;j<propertyNames.length;j++) {
      display=null;
      if (unlink ? counts[j]>0 : counts[j]===layers.length) {
        available|=1<<j;
        if (swap) {
          rows[0][j].next=rows[1][j].before;
          rows[1][j].next=rows[0][j].before;
        }
        first=null;
        for (i=0;i<rows.length;i++) {
          entry=rows[i][j];
          if (!entry) continue;
          if (!first) first=entry;
          if (JSON.stringify(first.next)!==JSON.stringify(entry.next)) mixed|=1<<j;
        }
        display=swap ? first.before : first.next;
      }
      values.push(display);
      if (swap) other.push(display===null ? null : rows[1][j].before);
    }
    if (!available) return {reason:unlink ? "propertyNoLinks" : "propertyNoEditable"};
    return {rows:rows,values:values,other:other,counts:counts,mixedMask:mixed,
      available:available,selectedMask:selected & available};
  }

  function applyPropertyEdit(key,comp,layers,mask,review) {
    var plan=planPropertyEdit(key,comp,layers), unlink=key==="unlinkProperties";
    var changes=[],started=false,restored=true,attempt=-1,count=0;
    var i,j,row,entry,prop,before,next,item,changed;
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    if (mask & ~review.available) return fail("invalid-selection");
    if (plan.reason || (mask & ~plan.available)) return fail("stale");
    for (i=0;i<layers.length;i++) {
      changed=false;
      row=plan.rows[i];
      for (j=0;j<propertyNames.length;j++) {
        if (!(mask & (1<<j))) continue;
        entry=row[j];
        if (JSON.stringify(entry)!==JSON.stringify(review.rows[i][j])) return fail("stale");
        if (!entry || (!unlink && JSON.stringify(entry.before)===JSON.stringify(entry.next))) continue;
        prop=transferProperty(layers[i],j);
        before=unlink ? prop.valueAtTime(comp.time,true) : prop.value;
        next=entry.next;
        if (j<3 && before.length===3) next=[next[0],next[1],before[2]];
        changes.push({prop:prop,before:before,next:next,expression:entry.expression});
        changed=true;
      }
      if (changed) count++;
    }
    if (!changes.length) return JSON.stringify({ok:true,count:0});
    try {
      app.beginUndoGroup("NYAWORKS · "+(unlink ? "Unlink properties" :
        key==="swapProperties" ? "Swap properties" : "Reset properties"));
      started=true;
      for (i=0;i<changes.length;i++) {
        item=changes[i];
        attempt=i;
        if (unlink) item.prop.expression="";
        item.prop.setValue(item.next);
      }
      return JSON.stringify({ok:true,count:count});
    } catch (writeError) {
      for (i=attempt;i>=0;i--) {
        item=changes[i];
        try { item.prop.setValue(item.before); } catch (restoreValue) { restored=false; }
        if (unlink) {
          try { item.prop.expression=item.expression; } catch (restoreLink) { restored=false; }
        }
      }
      return fail(restored ? "propertyFailed" : "partial");
    } finally {
      if (started) app.endUndoGroup();
    }
  }

  function transferLayerProperties(comp,targets,link) {
    var clip=propertyClipboard, jobs=[], changed=[], controls=[], started=false, restored=true;
    var i,j,layer,prop,before,next,job,item,sourceProp,effects,ref;
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    if (!clip) return fail("propertyEmpty");
    if (link) {
      try {
        if (clip.comp!==comp || !clip.source.index || comp.layer(clip.source.index)!==clip.source ||
            !propertyLayer(clip.source)) return fail("propertyMissing");
        for (i=0;i<propertyNames.length;i++) {
          if (!(clip.mask & (1<<i))) continue;
          sourceProp=transferProperty(clip.source,i);
          if (!sourceProp) return fail("propertyUnsupported");
          if (sourceProp.expressionEnabled) return fail("propertyExpression");
        }
      } catch (missing) { return fail("propertyMissing"); }
    }

    // Preflight the entire selection before adding effects or touching transform values.
    for (i=0;i<targets.length;i++) {
      layer=targets[i];
      if (layer===clip.source) continue;
      if (!propertyLayer(layer)) return fail("propertyUnsupported");
      if (link) {
        effects=layer.property("ADBE Effect Parade");
        if (!effects || (effects.canAddProperty && !effects.canAddProperty("ADBE Layer Control"))) return fail("propertyUnsupported");
      }
      job={layer:layer,items:[]};
      for (j=0;j<propertyNames.length;j++) {
        if (!(clip.mask & (1<<j))) continue;
        prop=transferProperty(layer,j);
        if (!prop || (link && !prop.canSetExpression)) return fail("propertyUnsupported");
        if (prop.numKeys || prop.expressionEnabled || prop.expression) return fail("propertyProtected");
        before=prop.value;
        next=clip.values[j];
        if (j<3 && before.length===3) next=[next[0],next[1],before[2]];
        if (!link && (j<3 ? next[0]===before[0] && next[1]===before[1] : before===next)) continue;
        job.items.push({prop:prop,before:before,next:next,index:j});
      }
      if (job.items.length) jobs.push(job);
    }
    if (targets.length===1 && targets[0]===clip.source) return fail("propertyTarget");
    if (!jobs.length) return JSON.stringify({ok:true,count:0});
    try {
      app.beginUndoGroup(link ? "NYAWORKS · Link properties" : "NYAWORKS · Paste properties");
      started=true;
      for (i=0;i<jobs.length;i++) {
        job=jobs[i];
        if (link) ref=mirrorControl(job.layer,clip.source,"Property Source",controls);
        for (j=0;j<job.items.length;j++) {
          item=job.items[j];
          changed.push(item);
          if (link) {
            mirrorExpression(item.prop,linkedTransformBody(ref,item.index));
          } else item.prop.setValue(item.next);
        }
      }
      return JSON.stringify({ok:true,count:jobs.length});
    } catch (writeError) {
      for (i=changed.length-1;i>=0;i--) {
        try {
          if (link) changed[i].prop.expression="";
          else changed[i].prop.setValue(changed[i].before);
        } catch (restoreError) { restored=false; }
      }
      for (i=controls.length-1;i>=0;i--) {
        try { controls[i].remove(); } catch (removeError) { restored=false; }
      }
      return fail(restored ? "propertyFailed" : "partial");
    } finally {
      if (started) app.endUndoGroup();
    }
  }

  // The clipboard holds values and interpolation data, never live AE properties.
  var animationClipboard = null;
  function editAnimationKeys(command,curve,scale) {
    var comp = app.project && app.project.activeItem;
    var align=command==="alignEndKeys", atIn=command==="pasteInKeys";
    var retime=align || command==="spaceKeys" || command==="scaleKeys";
    var copy=command==="copyKeys", clone=command==="cloneKeys" || command==="reverseClone";
    var reverse=command==="reverseClone" || command==="pasteReversedKeys";
    var readCurve=command==="read", curves=readCurve || command==="apply";
    var existing=curves || command==="ease" || command==="values";
    var layers = [], jobs = [], started = false, touched = false;
    var i, j, n, p, layer, track, clip, time, entry, target;
    function fail(code) {
      return JSON.stringify({ok:false,reason:code,layer:layer ? layer.index : 0,property:p ? p.name : ""});
    }
    function outcome() {
      return JSON.stringify({ok:true,count:clip.count*(clip.groups.length===1 && !copy ? layers.length : 1),
        layers:copy ? clip.groups.length : layers.length,frames:Math.round((clip.end-clip.start)/comp.frameDuration)});
    }
    function validLayer(l) {
      return !l.locked && !l.threeDLayer && l.matchName!=="ADBE Camera Layer" && l.matchName!=="ADBE Light Layer";
    }
    function supported(prop) {
      return prop && /^(ADBE Position|ADBE Scale|ADBE Rotate Z|ADBE Opacity)$/.test(prop.matchName) &&
        !prop.expression && !(prop.matchName==="ADBE Position" && prop.dimensionsSeparated);
    }
    function snapshot(prop,k) {
      var bez = KeyframeInterpolationType.BEZIER;
      var a = {time:prop.keyTime(k),value:prop.keyValue(k),
        incoming:prop.keyInInterpolationType(k),outgoing:prop.keyOutInterpolationType(k),
        label:typeof prop.keyLabel==="function" ? prop.keyLabel(k) : null};
      if (curves || a.incoming===bez || a.outgoing===bez) {
        a.easeIn=prop.keyInTemporalEase(k);
        a.easeOut=prop.keyOutTemporalEase(k);
        a.auto=prop.keyTemporalAutoBezier(k);
        a.continuous=prop.keyTemporalContinuous(k);
      }
      if (prop.isSpatial) {
        a.tin=prop.keyInSpatialTangent(k);
        a.tout=prop.keyOutSpatialTangent(k);
        a.spatialAuto=prop.keySpatialAutoBezier(k);
        a.spatialContinuous=prop.keySpatialContinuous(k);
      }
      return a;
    }
    function ease(values,spatial) {
      var result=[],q;
      for(q=0;q<values.length;q++) result.push(new KeyframeEase(
        reverse && !spatial ? -values[q].speed : values[q].speed,values[q].influence));
      return result;
    }
    function restore(prop,k,a,temporalOnly) {
      var inType=reverse?a.outgoing:a.incoming, outType=reverse?a.incoming:a.outgoing;
      var both=inType===KeyframeInterpolationType.BEZIER && outType===inType;
      prop.setInterpolationTypeAtKey(k,inType,outType);
      if(a.easeIn) {
        if(both) {
          prop.setTemporalAutoBezierAtKey(k,false);
          prop.setTemporalContinuousAtKey(k,false);
        }
        prop.setTemporalEaseAtKey(k,ease(reverse?a.easeOut:a.easeIn,prop.isSpatial),
          ease(reverse?a.easeIn:a.easeOut,prop.isSpatial));
        prop.setInterpolationTypeAtKey(k,inType,outType);
        if (both && a.continuous) prop.setTemporalContinuousAtKey(k,true);
        if (both && a.auto) prop.setTemporalAutoBezierAtKey(k,true);
      }
      if(temporalOnly) return;
      if(a.tin) {
        prop.setSpatialAutoBezierAtKey(k,false);
        prop.setSpatialContinuousAtKey(k,false);
        prop.setSpatialTangentsAtKey(k,reverse?a.tout:a.tin,reverse?a.tin:a.tout);
        if(a.spatialContinuous) prop.setSpatialContinuousAtKey(k,true);
        if(a.spatialAuto) prop.setSpatialAutoBezierAtKey(k,true);
      }
      if(a.label!==null) prop.setLabelAtKey(k,a.label);
      prop.setSelectedAtKey(k,true);
    }
    // Normalize the two temporal handles against each segment's duration and displacement.
    function rates(a,b) {
      var dt=b.time-a.time, result=[],d;
      if (!a.tout) {
        if(typeof a.value==="number") return [(b.value-a.value)/dt];
        for(d=0;d<a.easeOut.length;d++) result.push((b.value[d]-a.value[d])/dt);
        return result;
      }
      // Position speed is distance along the motion path, not a component velocity.
      var last=a.value, length=0,step,u,v,next,sq;
      for(step=1;step<=64;step++) {
        u=step/64; v=1-u; next=[]; sq=0;
        for(d=0;d<2;d++) {
          next[d]=v*v*v*a.value[d]+3*v*v*u*(a.value[d]+a.tout[d])+
            3*v*u*u*(b.value[d]+b.tin[d])+u*u*u*b.value[d];
          sq+=(next[d]-last[d])*(next[d]-last[d]);
        }
        length+=Math.sqrt(sq); last=next;
      }
      return [length/dt];
    }
    function validCurve(c) {
      if(!c || c.length!==4) return false;
      for(var h=0;h<4;h++) if(typeof c[h]!=="number" || !isFinite(c[h])) return false;
      return c[0]>=0.001 && c[0]<=1 && c[2]>=0 && c[2]<=0.999 &&
        c[1]>=-2 && c[1]<=3 && c[3]>=-2 && c[3]<=3;
    }
    function segment(a,b) {
      var bez=KeyframeInterpolationType.BEZIER,hold=KeyframeInterpolationType.HOLD;
      if(a.outgoing===hold || b.incoming===hold) return null;
      var rate=rates(a,b),out=[],incoming=[],result=null,d,x,y,r,s;
      for(d=0;d<rate.length;d++) {
        if(readCurve) {
          if(Math.abs(rate[d])<1e-8) continue;
          x=a.outgoing===bez ? a.easeOut[d].influence/100 : 1/3;
          y=b.incoming===bez ? b.easeIn[d].influence/100 : 1/3;
          r=a.outgoing===bez ? a.easeOut[d].speed/rate[d] : 1;
          s=b.incoming===bez ? b.easeIn[d].speed/rate[d] : 1;
          var candidate=[x,x*r,1-y,1-y*s];
          if(!validCurve(candidate)) return null;
          if(result) for(var h=0;h<4;h++) if(Math.abs(result[h]-candidate[h])>0.001) return null;
          result=candidate;
        } else {
          if(a.tout && (curve[1]<0 || curve[3]>1)) return null;
          if(Math.abs(rate[d])>=1e-8) result=curve;
          out.push(new KeyframeEase(rate[d]*curve[1]/curve[0],curve[0]*100));
          incoming.push(new KeyframeEase(rate[d]*(1-curve[3])/(1-curve[2]),(1-curve[2])*100));
        }
      }
      if(!readCurve) {
        a.outgoing=b.incoming=bez;
        a.easeOut=out; b.easeIn=incoming;
        a.auto=b.auto=a.continuous=b.continuous=false;
      }
      return result;
    }
    function updateExisting() {
      var src=animationClipboard,match,source,values=command==="values",c,m;
      if(!curves) {
        if(!src || src.comp!==comp.id) return fail("keysClipboard");
        if(src.groups.length!==1 && src.groups.length!==layers.length) return fail("keysPair");
      }
      for(i=0;i<layers.length;i++) {
        layer=layers[i];group=clip.groups[i];
        if(!curves) {
          source=src.groups[src.groups.length===1?0:i];
          if(source.length!==group.length) return fail("keysMismatch");
        }
        for(j=0;j<group.length;j++) {
          track=group[j];
          p=layer.property("ADBE Transform Group").property(track.match);
          if(curves) {
            if(track.keys.length<2 || (readCurve && clip.count!==2)) return fail("keysCurve");
            for(n=1;n<track.keys.length;n++) {
              c=segment(track.keys[n-1],track.keys[n]);
              if(!c) return fail("keysCurve");
            }
            if(readCurve) return JSON.stringify({ok:true,count:2,layers:1,curve:c});
            match=track;
          } else {
            match=null;
            for(m=0;m<source.length;m++) if(source[m].match===track.match) match=source[m];
            if(!match || match.keys.length!==track.keys.length) return fail("keysMismatch");
          }
          jobs.push({prop:p,indices:track.indices,items:match.keys});
        }
      }
      app.beginUndoGroup("NYAWORKS - "+command); started=true;
      for(i=0;i<jobs.length;i++) {
        p=jobs[i].prop;
        for(j=0;j<jobs[i].indices.length;j++) {
          k=jobs[i].indices[j];entry=jobs[i].items[j];touched=true;
          if(values) p.setValueAtKey(k,entry.value);
          else restore(p,k,entry,true);
        }
      }
      return outcome();
    }
    function retimeSelection() {
      var spacing=command==="spaceKeys", fd=comp.frameDuration, span=clip.end-clip.start;
      var points=[], times=[], rows=[], signature=[], changed=false, cursor, first, last, m, q, task;
      if(!align && span<eps) return fail(spacing?"keysThree":"keysSpan");
      for(i=0;i<layers.length;i++) {
        layer=layers[i];
        rows.push({index:layer.index,name:layer.name});
        group=clip.groups[i];
        for(j=0;j<group.length;j++) {
          track=group[j];
          p=layer.property("ADBE Transform Group").property(track.match);
          task={layer:layer,prop:p,items:track.keys,first:track.indices[0],last:track.indices[track.indices.length-1]};
          jobs.push(task);
          signature.push([layer.index,track.match,track.indices]);
          for(n=0;n<track.keys.length;n++) {
            points.push(track.keys[n]);
            signature.push(track.keys[n].time);
          }
        }
      }
      points.sort(function(a,b){return a.time-b.time;});
      for(m=0;m<points.length;m++) {
        if(!times.length || points[m].time-times[times.length-1]>eps) times.push(points[m].time);
        points[m].slot=times.length-1;
      }
      if(spacing && times.length<3) return fail("keysThree");
      if(command==="scaleKeys") {
        if(!scale) {
          toolReview={key:command,token:String(new Date().getTime())+"-"+(++toolSerial),comp:comp,
            layers:layers,signature:JSON.stringify(signature),fd:fd};
          return JSON.stringify({ok:true,key:command,token:toolReview.token,compName:comp.name,rows:rows,
            count:clip.count,initialFrames:span/fd,slots:times.length});
        }
        var review=toolReview;
        if(!review || review.key!==command || review.token!==scale.token || review.comp!==comp ||
           review.fd!==fd || review.signature!==JSON.stringify(signature)) return fail("stale");
        for(m=0;m<layers.length;m++) if(layers[m]!==review.layers[m]) return fail("stale");
        toolReview=null;
      }
      // Compute one destination per distinct time, including keys shared by multiple tracks.
      var start=(!scale || !scale.end) ? clip.start : clip.end-scale.frames*fd;
      for(m=0;m<times.length;m++) {
        cursor=align ? comp.time-(clip.end-times[m]) : spacing ? clip.start+span*m/(times.length-1) :
          start+Math.round((times[m]-clip.start)/span*scale.frames+1e-8)*fd;
        if(m && cursor-times[m-1]<eps) {layer=null;p=null;return fail("keysOverlap");}
        times[m]=cursor;
      }
      for(m=0;m<jobs.length;m++) {
        task=jobs[m]; layer=task.layer; p=task.prop;
        first=times[task.items[0].slot]; last=times[task.items[task.items.length-1].slot];
        if(first < -eps || last>=comp.duration-eps || first<layer.inPoint-eps || last>=layer.outPoint-eps)
          return fail("keysRange");
        // Consecutive selection: neither edge may cross an unselected neighbour.
        if((task.first>1 && first<=p.keyTime(task.first-1)+eps) ||
           (task.last<p.numKeys && last>=p.keyTime(task.last+1)-eps)) return fail("keysConflict");
        for(q=0;q<task.items.length;q++) {
          entry=task.items[q];
          entry.dest=times[entry.slot];
          if(Math.abs(entry.dest-entry.time)>eps) task.move=changed=true;
        }
      }
      if(!changed) return JSON.stringify({ok:true,count:0,layers:layers.length});
      // Only the selected contiguous block lies between these neighbours, even after a partial write.
      function replaceBlock(job,original) {
        var prop=job.prop,h,item,t,idx;
        for(h=prop.numKeys-job.tail;h>=job.first;h--) prop.removeKey(h);
        for(h=0;h<job.items.length;h++) {
          item=job.items[h]; t=original?item.time:item.dest;
          prop.setValueAtTime(t,item.value);
        }
        for(h=0;h<job.items.length;h++) {
          item=job.items[h]; idx=job.first+h; t=original?item.time:item.dest;
          if(Math.abs(prop.keyTime(idx)-t)>eps) throw Error("key time");
          restore(prop,idx,item);
        }
      }
      app.beginUndoGroup("NYAWORKS - "+command); started=true;
      var attempted=[],rolledBack=true;
      try {
        for(m=0;m<jobs.length;m++) {
          task=jobs[m]; if(!task.move) continue;
          layer=task.layer; p=task.prop;
          task.tail=p.numKeys-task.last;
          attempted.push(task);
          replaceBlock(task,false);
        }
      } catch(writeError) {
        for(m=attempted.length-1;m>=0;m--) {
          try {replaceBlock(attempted[m],true);} catch(restoreError) {rolledBack=false;}
        }
        return fail(rolledBack?"keysRestored":"partial");
      }
      return JSON.stringify({ok:true,count:clip.count,layers:layers.length});
    }
    function nativeReverse() {
      var count=0,total=0,lo=Infinity,hi=-Infinity,props,inds,has;
      for(i=0;i<layers.length;i++) {
        layer=layers[i];props=layer.selectedProperties;has=false;
        for(j=0;j<props.length;j++) {
          p=props[j];
          if(p.propertyType!==PropertyType.PROPERTY || !p.numKeys) continue;
          inds=p.selectedKeys;
          for(n=0;n<inds.length;n++) {
            time=p.keyTime(inds[n]);lo=Math.min(lo,time);hi=Math.max(hi,time);count++;has=true;
          }
        }
        if(has) total++;
      }
      if(!count) return fail("keysEmpty");
      if(hi-lo<eps) return fail("keysSpan");
      // AE Keyframe Assistant > Time-Reverse Keyframes (verified in Chinese AE 23.6).
      var id=findLocalizedMenuCommand(["时间反向关键帧","Time-Reverse Keyframes"]) || 3693;
      if(!executeMenuCommand(id)) return fail("keysNative");
      return JSON.stringify({ok:true,count:count,layers:total});
    }
    try {
      if(command==="clear") animationClipboard=null;
      if(command==="status" || command==="clear") {
        clip=animationClipboard;
        if(!clip || !comp || !(comp instanceof CompItem) || clip.comp!==comp.id)
          return JSON.stringify({ok:true,count:0,layers:0});
        return JSON.stringify({ok:true,count:clip.count,layers:clip.groups.length});
      }
      if(command==="apply" && !validCurve(curve)) return fail("keysCurve");
      if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
      var selected=comp.selectedLayers,eps=comp.frameDuration/10000;
      for(i=0;i<selected.length;i++) layers.push(selected[i]);
      layers.sort(function(a,b){return a.index-b.index;});
      if(!layers.length) return fail("no-selected-layers");
      if(command==="reverseKeys") return nativeReverse();
      if(copy || clone || existing || retime) {
        clip={comp:comp.id,start:Infinity,end:-Infinity,count:0,groups:[]};
        var active=[],props,keys,group,k,a;
        for(i=0;i<layers.length;i++) {
          layer=layers[i]; props=layer.selectedProperties; group=[];
          for(j=0;j<props.length;j++) {
            p=props[j];
            if(p.propertyType!==PropertyType.PROPERTY || !p.numKeys) continue;
            keys=p.selectedKeys;
            if(!keys.length) continue;
            if(!validLayer(layer) || !supported(p) || p.propertyGroup(1).matchName!=="ADBE Transform Group")
              return fail("keysUnsupported");
            track={match:p.matchName,keys:[],indices:[]};
            for(n=0;n<keys.length;n++) {
              k=keys[n];
              if(n && k!==keys[n-1]+1) return fail("keysGap");
              if(p.isSpatial && p.keyRoving(k)) return fail("keysUnsupported");
              a=snapshot(p,k);
              if(reverse && (a.incoming===KeyframeInterpolationType.HOLD || a.outgoing===KeyframeInterpolationType.HOLD))
                return fail("keysHold");
              track.keys.push(a); track.indices.push(k);
              clip.start=Math.min(clip.start,a.time);
              clip.end=Math.max(clip.end,a.time);
              clip.count++;
            }
            group.push(track);
          }
          if(group.length) {clip.groups.push(group); active.push(layer);}
        }
        if(!clip.count) return fail("keysEmpty");
        if(copy) {animationClipboard=clip; return outcome();}
        layers=active;
        if(retime) return retimeSelection();
        if(existing) return updateExisting();
      } else {
        clip=animationClipboard;
        if(!clip || clip.comp!==comp.id) return fail("keysClipboard");
        if(atIn && clip.groups.length!==1) return fail("keysSingleSource");
        if(clip.groups.length!==1 && clip.groups.length!==layers.length) return fail("keysPair");
      }
      // Keep all tracks of a source on one time axis, even at different layer in points.
      var origin, job, index, left, right;
      for(i=0;i<layers.length;i++) {
        layer=layers[i]; p=null;
        origin=atIn?layer.inPoint:comp.time;
        if(!validLayer(layer)) return fail("keysUnsupported");
        group=clip.groups[clip.groups.length===1?0:i];
        for(j=0;j<group.length;j++) {
          track=group[j];
          p=layer.property("ADBE Transform Group").property(track.match);
          if(!supported(p) || p.matchName!==track.match) return fail("keysUnsupported");
          job={layer:layer,prop:p,selected:p.selectedKeys,originalCount:p.numKeys,
            staticValue:p.numKeys===0?p.value:null,first:1,items:[]};
          for(n=0;n<track.keys.length;n++) {
            entry=track.keys[reverse?track.keys.length-1-n:n];
            if(reverse && (entry.incoming===KeyframeInterpolationType.HOLD || entry.outgoing===KeyframeInterpolationType.HOLD))
              return fail("keysHold");
            time=origin+(reverse?clip.end-entry.time:entry.time-clip.start);
            if(time < -eps || time >= comp.duration-eps || time < layer.inPoint-eps || time >= layer.outPoint-eps) return fail("keysRange");
            job.items.push({time:time,entry:entry});
          }
          left=job.items[0].time; right=job.items[job.items.length-1].time;
          for(k=1;k<=p.numKeys;k++) {
            if(p.keyTime(k)<left-eps) job.first++;
            else if(p.keyTime(k)<=right+eps) return fail("keysConflict");
          }
          jobs.push(job);
        }
      }
      app.beginUndoGroup("NYAWORKS - "+command); started=true;
      try {
        for(i=0;i<jobs.length;i++) {
          job=jobs[i]; layer=job.layer; p=job.prop;
          keys=job.selected;
          for(j=0;j<keys.length;j++) p.setSelectedAtKey(keys[j],false);
          for(j=0;j<job.items.length;j++) {
            target=job.items[j];
            p.setValueAtTime(target.time,target.entry.value);
          }
          for(j=0;j<job.items.length;j++) {
            target=job.items[j]; index=job.first+j;
            if(Math.abs(p.keyTime(index)-target.time)>eps) throw Error("key time");
            restore(p,index,target.entry);
          }
        }
      } catch(pasteError) {
        // Preflight proved that this insertion block contained no original keys.
        var restored=true, dest, added;
        for(;i>=0;i--) {
          job=jobs[i]; dest=job.prop;
          try {
            added=dest.numKeys-job.originalCount;
            for(j=added-1;j>=0;j--) dest.removeKey(job.first+j);
            if(!job.originalCount && added && job.staticValue!==undefined) dest.setValue(job.staticValue);
            for(j=0;j<job.selected.length;j++) dest.setSelectedAtKey(job.selected[j],true);
          } catch(cleanupError) {restored=false;}
        }
        return fail(restored?"keysPasteRestored":"partial");
      }
      return outcome();
    } catch(e) {
      return fail(touched?"partial":"keysUnsupported");
    } finally {if(started) app.endUndoGroup();}
  }

  function runLayerTool(key, token, value, reverse) {
    if(key==="alignEndKeys" || key==="spaceKeys" || key==="scaleKeys") {
      if(arguments.length===1) return editAnimationKeys(key);
      if(key==="scaleKeys" && arguments.length===4 && typeof token==="string" && /^\d+-\d+$/.test(token) &&
         typeof value==="number" && isFinite(value) && value>=1 && value===Math.floor(value) && typeof reverse==="boolean")
        return editAnimationKeys(key,null,{token:token,frames:value,end:reverse});
      return JSON.stringify({ok:false,reason:"invalid-selection"});
    }
    if (arguments.length===1 && (key==="cloneKeys" || key==="copyKeys" || key==="pasteKeys" || key==="pasteInKeys" || key==="reverseKeys" || key==="pasteReversedKeys")) return editAnimationKeys(key);
    if(arguments.length===2) {
      if(key==="copyKeys" && (token==="status" || token==="clear" || token==="ease" || token==="values")) return editAnimationKeys(token);
      if(key==="cloneKeys" && token==="reverseClone") return editAnimationKeys(token);
      if(key==="curveKeys" && token==="read") return editAnimationKeys(token);
    }
    if(key==="curveKeys" && arguments.length===3 && token==="apply") return editAnimationKeys(token,value);
    // Offset icons submit one delta per selected layer in timeline order.
    // Retain numeric intervals for older panels that are still open.
    var planned = key === "offset" && arguments.length === 4 &&
      (reverse === "playhead" || reverse === "fixed") && Object.prototype.toString.call(value) === "[object Array]";
    var timing, attempted = -1, restored = true;
    var comp, i, j, layer, parent, first, last, item, old, rows = [], all = [], targets = [], copies = [];
    var changes = [], order, count = 0, started = false, allOn = true, prop, before, after, axis, slot;
    var navigate = key === "locateLayerSource" || key === "openSourceFolder";
    var move = key === "moveToLayer", destinations = [];
    var editTime = key === "trimIn" || key === "trimOut" || key === "matchWorkArea" ||
      key === "extendToStart" || key === "extendToEnd" || key === "extendBoth" ||
      key === "setDuration" || key === "splitLayer";
    var marker = key === "addMarker";
    var markerOpen = marker && arguments.length === 2 && (token === "edit" || token === "batch");
    var markerApply = marker && arguments.length === 4 && typeof token === "string" && typeof reverse === "string" &&
      Object.prototype.toString.call(value) === "[object Array]";
    var connect = key === "connectLayers";
    var connectOpen = connect && arguments.length === 2 && token === "settings";
    var mirror = key === "mirrorLayers";
    var mirrorOpen = mirror && arguments.length === 2 && token === "settings";
    var distribute = key === "distributeLayers" || key === "gridLayers" || key === "radialLayers";
    var distributeOpen = distribute && arguments.length === 3 && token === "settings";
    var copying=key==="copyProperties", transfer=key==="pasteProperties" || key==="linkProperties";
    var propertyEdit=key==="unlinkProperties" || key==="resetProperties" || key==="swapProperties";
    var modal = propertyEdit || copying || ((mirror || connect) && token !== "quick") || distribute || markerOpen || markerApply || move || key === "setDuration" || key === "setLabel" || key === "sortLayers" || key === "linkParent" ||
      key === "chainParent" || key === "offset";
    var arrange = move || key === "moveUp" || key === "moveDown" || key === "toTop" ||
      key === "toBottom" || key === "reverseOrder" || key === "sortLayers";
    var toggle = key === "visibility" ? "enabled" : "";
    var binding = key === "linkParent" || key === "chainParent" || key === "unlinkParent";
    function fail(reason) { return JSON.stringify({ok:false,reason:reason}); }
    function done() { return JSON.stringify({ok:true,count:count}); }
    function change(target, field, next) {
      if (target[field] !== next) changes.push({target:target,field:field,next:next});
    }
    try {
      if (key === "soloLayers") {
        if (arguments.length !== 1 && !(arguments.length === 2 && token === "label")) return fail("invalid-selection");
        comp = app.project && app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
        return runExclusiveSolo(comp, token === "label");
      }
      if (connect && !connectOpen && (arguments.length !== 4 || typeof token !== "string" ||
          (token !== "quick" && !/^\d+-\d+$/.test(token)) || !validConnectionSpec(value,reverse))) return fail("invalid-selection");
      if (mirror && !mirrorOpen && (arguments.length !== 4 || typeof token !== "string" ||
          (token !== "quick" && !/^\d+-\d+$/.test(token)) || !validMirrorSpec(value,reverse) ||
          (token === "quick" && (value.length!==3 || value[0]!==0 || value[1]!==0 || value[2]!==-1)))) return fail("invalid-selection");
      if (distribute && !isSupportedTextEditorLanguage(distributeOpen ? value : reverse)) return fail("invalid-selection");
      if (distribute && !distributeOpen && (arguments.length !== 4 || typeof token !== "string" || !/^\d+-\d+$/.test(token) ||
          !validLayoutSpec(key,value))) return fail("invalid-selection");
      if (typeof key !== "string" || (!transfer && !mirror && !connect && !distribute && !editTime && !navigate && !modal && !arrange && !toggle && !binding &&
          key !== "duplicateLayer" && key !== "randomLabel" && key !== "addMarker" &&
          key !== "flipX" && key !== "flipY")) return fail("invalid-selection");
      if (planned && typeof token !== "string") return fail("invalid-selection");
      if (!mirror && !connect && !distribute && !planned && !markerOpen && !markerApply && !(marker && arguments.length === 2 && token === "remove") &&
          arguments.length !== 1 && (!modal || arguments.length !== 4 ||
          typeof value !== "number" || !isFinite(value) || value !== Math.floor(value) ||
          typeof reverse !== "boolean" || typeof token !== "string")) return fail("invalid-selection");
      comp = app.project && app.project.activeItem;
      if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
      for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        all.push(layer);
        if (!layer.selected) {
          if (move) destinations.push({index:i,name:layer.name,locked:layer.locked});
          continue;
        }
        if (!navigate && layer.locked) return fail("locked");
        targets.push(layer);
        if (toggle && !layer[toggle]) allOn = false;
        if (modal) rows.push({index:i,name:layer.name});
      }
      if (!targets.length) return fail("no-selected-layer");
      if (key==="swapProperties" && targets.length!==2) return fail("propertyPair");
      if (transfer) return transferLayerProperties(comp,targets,key==="linkProperties");
      if (copying && (targets.length!==1 || !propertyLayer(targets[0]))) return fail("propertySource");
      if (distribute && targets.length<2) return fail("multi");
      if (navigate) return navigateLayerSource(comp, targets, key === "openSourceFolder");
      if (move && !destinations.length) return fail("noDestination");
      if (targets.length < 2 && (connect || key === "sortLayers" || key === "reverseOrder" ||
          key === "linkParent" || key === "chainParent")) return fail("multi");

      if (key === "offset") {
        if (!(comp.frameDuration > 0) || !(comp.duration > 0)) return fail("range");
        timing = {playhead:comp.time / comp.frameDuration, end:comp.duration / comp.frameDuration,
          display:typeof comp.displayStartFrame === "number" ? comp.displayStartFrame :
            Math.round((comp.displayStartTime || 0) / comp.frameDuration)};
        for (i = 0; i < targets.length; i++) {
          rows[i].inFrame = targets[i].inPoint / comp.frameDuration;
          rows[i].outFrame = targets[i].outPoint / comp.frameDuration;
        }
      }

      if (modal) {
        if (arguments.length === 1 || markerOpen || connectOpen || mirrorOpen || distributeOpen) {
          var markerMode = token;
          if (key === "setDuration" && !(comp.frameDuration > 0)) return fail("timeSpan");
          token = String(new Date().getTime()) + "-" + (++toolSerial);
          toolReview = {token:token, key:key, comp:comp, layers:targets, rows:rows, size:all.length,
            duration:comp.frameDuration, timing:timing, states:[]};
          if (move) {
            toolReview.all = all;
            toolReview.destinations = destinations;
          }
          for (i = 0; i < targets.length; i++) {
            layer = targets[i];
            toolReview.states.push([layer.parent,layer.startTime,layer.inPoint,layer.outPoint,layer.label]);
          }
          if (key === "sortLayers") {
            toolReview.sortKeys = [];
            for (i = 0; i < targets.length; i++) toolReview.sortKeys.push(layerSortKeys(targets[i]));
            toolReview.orders = layerSortOrders(toolReview.sortKeys);
            return JSON.stringify({ok:true,key:key,token:token,compName:comp.name,rows:rows,orders:toolReview.orders});
          }
          if (propertyEdit) {
            var editPlan=planPropertyEdit(key,comp,targets);
            if (editPlan.reason) { toolReview=null; return fail(editPlan.reason); }
            toolReview.time=comp.time;
            toolReview.editPlan=editPlan;
            return JSON.stringify({ok:true,key:key,token:token,compName:comp.name,rows:rows,
              values:editPlan.values,other:editPlan.other,selectedMask:editPlan.selectedMask,
              mixedMask:editPlan.mixedMask,counts:editPlan.counts});
          }
          if (copying) {
            var snapshot=readTransformValues(targets[0],comp.time);
            toolReview.time=comp.time;
            toolReview.values=snapshot.values;
            return JSON.stringify({ok:true,key:key,token:token,compName:comp.name,rows:rows,
              values:snapshot.values,selectedMask:snapshot.selectedMask});
          }
          if (distribute) toolReview.time=comp.time;
          if (markerOpen) return reviewLayerMarkers(comp,targets,toolReview,markerMode);
          if (key === "setDuration") {
            return JSON.stringify({ok:true,key:key,token:token,compName:comp.name,rows:rows,
              frameDuration:comp.frameDuration,
              initialFrames:Math.max(1,Math.round((targets[0].outPoint-targets[0].inPoint)/comp.frameDuration))});
          }
          return JSON.stringify({ok:true,key:key,token:token,compName:comp.name,rows:rows,timing:timing,
            destinations:move ? destinations : undefined});
        }
        old = toolReview;
        if (!old || old.comp !== comp || old.token !== token || old.key !== key || old.size !== all.length ||
            old.duration !== comp.frameDuration || old.layers.length !== targets.length) return fail("stale");
        if ((propertyEdit || copying || distribute) && old.time!==comp.time) return fail("stale");
        if (planned && (!old.timing || timing.end !== old.timing.end || timing.display !== old.timing.display ||
            (reverse === "playhead" && timing.playhead !== old.timing.playhead))) return fail("stale");
        if (planned && value.length !== targets.length) return fail("invalid-selection");
        if (move) {
          for (i = 0; i < destinations.length; i++) {
            item = destinations[i];
            if (old.all[item.index - 1] !== all[item.index - 1] ||
                old.destinations[i].index !== item.index || old.destinations[i].name !== item.name ||
                old.destinations[i].locked !== item.locked) return fail("stale");
          }
          if (value < 1 || value > all.length || all[value - 1].selected) return fail("invalid-selection");
        }
        for (i = 0; i < targets.length; i++) {
          item = old.states[i]; layer = targets[i];
          if (old.layers[i] !== layer || old.rows[i].index !== layer.index || old.rows[i].name !== layer.name ||
              item[0] !== layer.parent || item[1] !== layer.startTime || item[2] !== layer.inPoint ||
              item[3] !== layer.outPoint || item[4] !== layer.label) return fail("stale");
        }
        if ((key === "setDuration" && (value < 1 || reverse)) ||
            (key === "setLabel" && (value < 0 || value > 16 || reverse)) ||
            (key === "sortLayers" && (value < 0 || value > 8 || (value === 5 && reverse))) ||
            (key === "linkParent" && (value < 0 || value >= targets.length || reverse)) ||
            (key === "chainParent" && value !== 0) ||
            (key === "offset" && !planned && (value === 0 || Math.abs(value) > 99999))) return fail("invalid-selection");
        toolReview = null;
      }

      if ((copying || propertyEdit) && (value<1 || value>31 || reverse)) return fail("invalid-selection");
      if (propertyEdit) return applyPropertyEdit(key,comp,targets,value,old.editPlan);
      if (copying) {
        var current=readTransformValues(targets[0],comp.time);
        for (i=0;i<propertyNames.length;i++) {
          if (!(value & (1<<i))) continue;
          if (old.values[i]===null) return fail("propertyUnsupported");
          if (JSON.stringify(current.values[i])!==JSON.stringify(old.values[i])) return fail("stale");
          count++;
        }
        propertyClipboard={comp:comp,source:targets[0],mask:value,values:old.values};
        return done();
      }
      if (distribute) {
        if (key==="gridLayers" && value[0]>targets.length) return fail("invalid-selection");
        return applyLayerDistribution(comp,targets,value,reverse,key);
      }
      if (mirror) return createLayerMirrors(comp,targets,value,reverse);
      if (connect) return createLayerConnections(comp,targets,value,reverse);
      if (marker) return writeLayerMarkers(comp,targets,token || "add",value,reverse,old);
      if (editTime) return runLayerTiming(comp,targets,key,value);
      if (arrange) {
        if (key === "sortLayers" && (value === 4 || value === 8)) {
          for (i = 0; i < targets.length; i++) {
            if (old.sortKeys[i][value] !== layerSortKeys(targets[i])[value]) return fail("stale");
          }
        }
        order = layerToolOrder(key, all, targets, value, reverse,
          key === "sortLayers" ? old.orders[value][reverse ? 1 : 0] : null);
        first = all.length; last = -1;
        for (i = 0; i < all.length; i++) {
          if (order[i] === all[i]) continue;
          first = Math.min(first,i); last = i;
          if (order[i].selected) count++;
        }
        if (!count) return done();
        for (i = first; i <= last; i++) if (layerHasTrackMatteDependency(all[i])) return fail("matte");
      } else if (key === "duplicateLayer") {
        for (i = 0; i < targets.length; i++) {
          if (layerHasTrackMatteDependency(targets[i])) return fail("matte");
        }
      } else if (binding) {
        if (key === "chainParent" && reverse) targets.reverse();
        first = key === "linkParent" ? targets[value] : targets[0];
        if (key !== "unlinkParent") {
          // The retained root must not already descend from a proposed child.
          for (parent = first.parent; parent; parent = parent.parent) {
            if (parent.selected) return fail("cycle");
          }
        }
        for (i = 0; i < targets.length; i++) {
          layer = targets[i];
          if (key !== "unlinkParent" && layer === first) continue;
          parent = key === "unlinkParent" ? null : key === "linkParent" ? first : targets[i-1];
          change(layer,"parent",parent);
        }
      } else {
        for (i = 0; i < targets.length; i++) {
          layer = targets[i];
          if (toggle) change(layer,toggle,!allOn);
          else if (key === "setLabel") change(layer,"label",value);
          else if (key === "randomLabel") {
            slot = 1 + Math.floor(Math.random() * (layer.label ? 15 : 16));
            if (layer.label && slot >= layer.label) slot++;
            change(layer,"label",slot);
          } else if (key === "offset") {
            var delta = planned ? value[i] : (reverse ? targets.length - 1 - i : i) * value;
            if (typeof delta !== "number" || !isFinite(delta)) return fail("invalid-selection");
            if (Math.abs(delta) < 0.0000001) continue;
            after = layer.startTime + delta * comp.frameDuration;
            if (!isFinite(after) || Math.abs(after) > 10800) return fail("range");
            changes.push({target:layer,field:"startTime",next:after,before:layer.startTime});
          } else {
            prop = layer.property("ADBE Transform Group");
            prop = prop && prop.property("ADBE Scale");
            if (!prop || prop.numKeys || prop.expressionEnabled) return fail("scale");
            before = prop.value; axis = key === "flipX" ? 0 : 1;
            if (!before || before.length < 2 || !isFinite(before[axis])) return fail("scale");
            after = before.slice(0); after[axis] *= -1;
            if (after[axis] !== before[axis]) changes.push({scale:prop,next:after});
          }
        }
      }
      if (!arrange && key !== "duplicateLayer" && !changes.length) return done();
      app.beginUndoGroup("NYAWORKS " + key);
      started = true;
      if (arrange) {
        // Work backwards from stable neighbours. Never call a move method on an unselected layer.
        for (i = order.length - 1; i >= 0; i--) {
          layer = order[i];
          if (!layer.selected) continue;
          if (i === order.length - 1) {
            if (layer.index !== order.length) layer.moveToEnd();
          } else if (layer.index + 1 !== order[i+1].index) layer.moveBefore(order[i+1]);
        }
        for (i = 0; i < order.length; i++) if (order[i].index !== i+1) return fail("partial");
      } else if (key === "duplicateLayer") {
        for (i = targets.length - 1; i >= 0; i--) copies.push(targets[i].duplicate());
        for (i = 0; i < targets.length; i++) targets[i].selected = false;
        for (i = 0; i < copies.length; i++) copies[i].selected = true;
        count = copies.length;
      } else {
        for (j = 0; j < changes.length; j++) {
          item = changes[j];
          if (item.scale) item.scale.setValue(item.next);
          else {
            attempted = j;
            item.target[item.field] = item.next;
            if (key === "offset" && Math.abs(item.target.startTime - item.next) > 0.000001) throw new Error("offset-write");
          }
          count++;
        }
      }
      return done();
    } catch (error) {
      if (started && key === "offset") {
        for (; attempted >= 0; attempted--) {
          item = changes[attempted];
          try {
            if (item.target.startTime !== item.before) item.target.startTime = item.before;
            if (Math.abs(item.target.startTime - item.before) > 0.000001) restored = false;
          } catch (restoreError) { restored = false; }
        }
        return fail(restored ? "host-error" : "partial");
      }
      return fail(started ? "partial" : "host-error");
    } finally {
      if (started) app.endUndoGroup();
    }
  }

  var renameReview = null, renameSerial = 0;
  function runLayerRename(token, encodedNames) {
    var comp, layer, old, row, i, name, parts, review, rows = [], changes = [];
    var applying = arguments.length > 0, started = false, attempted = 0, restored = true;
    function fail(reason) { return JSON.stringify({ok:false, reason:reason}); }
    try {
      comp = app.project && app.project.activeItem;
      if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
      if (applying) {
        review = renameReview;
        if (!review || review.token !== token || review.comp !== comp || review.id !== comp.id ||
            review.rows.length !== comp.numLayers) return fail("stale-rename");
        if (typeof encodedNames !== "string" || !encodedNames) return fail("invalid-rename");
        parts = encodedNames.split("|");
      }
      var target = 0;
      for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (!(layer.id > 0)) return fail("missing-layer-id");
        row = {id:layer.id, index:i, name:layer.name, selected:!!layer.selected, locked:!!layer.locked};
        if (!applying) {
          rows.push(row);
          continue;
        }
        old = review.rows[i-1];
        if (old.id !== row.id || old.name !== row.name || old.selected !== row.selected ||
            old.locked !== row.locked) return fail("stale-rename");
        if (!row.selected || row.locked) continue;
        if (target >= parts.length) return fail("invalid-rename");
        name = decodeURIComponent(parts[target++]);
        if (name === row.name) continue;
        if (!/\S/.test(name) || /[\x00-\x1f\u2028\u2029]/.test(name)) return fail("invalid-rename");
        changes.push({layer:layer, before:row.name, after:name});
      }
      if (!applying) {
        token = String(new Date().getTime()) + "-" + (++renameSerial);
        renameReview = {comp:comp, id:comp.id, token:token, rows:rows};
        return JSON.stringify({ok:true, token:token, compName:comp.name, rows:rows});
      }
      if (target !== parts.length || !changes.length) return fail("invalid-rename");
      renameReview = null;
      app.beginUndoGroup("NYAWORKS Batch Rename");
      started = true;
      for (i = 0; i < changes.length; i++) {
        attempted++;
        changes[i].layer.name = changes[i].after;
        if (changes[i].layer.name !== changes[i].after) throw new Error("rename-write");
      }
      return JSON.stringify({ok:true, count:changes.length});
    } catch (error) {
      for (i = attempted - 1; i >= 0; i--) {
        try {
          if (changes[i].layer.name !== changes[i].before) changes[i].layer.name = changes[i].before;
          if (changes[i].layer.name !== changes[i].before) restored = false;
        } catch (restoreError) { restored = false; }
      }
      return fail(restored ? "rename-failed" : "rename-rollback-failed");
    } finally {
      if (started) app.endUndoGroup();
    }
  }

  var reviewedLockComp = null;
  function runLayerLocks(kind, compId, ids, select) {
    var locking = kind === "lockSelected", apply = typeof ids !== "undefined";
    var comp, layer, i, key, parts, wanted = {}, rows = [], targets = [], selected = [];
    var undoStarted = false, attempted = 0;
    function fail(reason) { return JSON.stringify({ok:false, reason:reason}); }
    function setSelection(item, value) {
      item.selected = value;
      if (item.selected !== value) throw new Error("selection-write");
    }
    if (!locking && kind !== "locked" && kind !== "unlockAll") return fail("invalid-selection");
    try {
      comp = app.project && app.project.activeItem;
      if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
      if (apply) {
        if (locking || typeof ids !== "string" || !ids || typeof select !== "boolean") return fail("invalid-selection");
        if (comp !== reviewedLockComp || comp.id !== compId) return fail("stale-locks");
        parts = ids.split(",");
        for (i = 0; i < parts.length; i++) {
          key = "id" + parts[i];
          if (!/^[1-9][0-9]*$/.test(parts[i]) || wanted[key]) return fail("invalid-selection");
          wanted[key] = true;
        }
      }
      for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        if (layer.locked) {
          if (locking) continue;
          if (apply) {
            if (wanted["id" + layer.id]) targets.push(layer);
          } else {
            if (!(layer.id > 0)) return fail("lock-failed");
            rows.push({id:layer.id, index:i, name:layer.name});
          }
        } else if ((locking || select) && layer.selected) {
          if (locking) targets.push(layer);
          else selected.push(layer);
        }
      }
      if (!locking && !apply) {
        reviewedLockComp = comp;
        if (!rows.length) return fail("no-locked");
        return JSON.stringify({ok:true, compId:comp.id, compName:comp.name, layers:rows});
      }
      if (apply && targets.length !== parts.length) return fail("stale-locks");
      if (!targets.length) return fail("no-selected-layer");
      app.beginUndoGroup(locking ? "NYAWORKS Lock Layers" : "NYAWORKS Unlock Layers");
      undoStarted = true;
      for (i = 0; i < targets.length; i++) {
        layer = targets[i];
        attempted++;
        if (locking) setSelection(layer, false);
        layer.locked = locking;
        if (layer.locked !== locking) throw new Error("lock-write");
        if (!locking && select) setSelection(layer, true);
      }
      for (i = 0; i < selected.length; i++) setSelection(selected[i], false);
      reviewedLockComp = null;
      return JSON.stringify({ok:true, count:targets.length});
    } catch (error) {
      for (i = attempted - 1; i >= 0; i--) {
        layer = targets[i];
        try { if (!locking && select && layer.selected) layer.selected = false; } catch (ignoredClear) {}
        try { if (layer.locked === locking) layer.locked = !locking; } catch (ignoredLock) {}
        try { if (locking) layer.selected = true; } catch (ignoredRestore) {}
      }
      if (undoStarted) {
        for (i = 0; i < selected.length; i++) {
          try { selected[i].selected = true; } catch (ignoredSelection) {}
        }
      }
      return fail("lock-failed");
    } finally {
      if (undoStarted) app.endUndoGroup();
    }
  }

  function runLayerSelection(kind, mode) {
    var allowed = "|text|solid|shape|adjustment|null|camera|light|precomp|all|invert|clear|current|before|after|work|image|video|audio|source|label|threeD|twoD|guide|parent|ancestors|children|descendants|siblings|family|root|keys|expression|effect|mask|blur|remap|collapse|solo|hidden|";
    var layers = [null], previous = [false], desired = [false], changed = [], seeds = 0;
    var comp, layer, i, match, matches = 0, count = 0, refs = {}, index;
    function fail(reason) { return JSON.stringify({ok:false, reason:reason}); }
    if (typeof kind !== "string" || !/^[a-zA-Z]+$/.test(kind) || allowed.indexOf("|" + kind + "|") < 0 ||
        (mode !== "replace" && mode !== "add" && mode !== "remove" && mode !== "filter") ||
        ((kind === "clear" || kind === "invert") && mode !== "replace")) return fail("invalid-selection");
    try {
      comp = app.project && app.project.activeItem;
      if (!comp || !(comp instanceof CompItem)) return fail("no-active-comp");
      for (i = 1; i <= comp.numLayers; i++) {
        layer = comp.layer(i);
        layers[i] = layer;
        previous[i] = !!layer.selected;
        if (previous[i] && !layer.locked) seeds++;
      }
      if (/^(source|label|parent|ancestors|children|descendants|siblings|family)$/.test(kind)) {
        if (!seeds) return fail("no-selected-layer");
        refs = selectionReferences(layers, previous, kind);
      }
      if ((mode === "filter" || mode === "remove") && !seeds) return fail("no-selected-layer");
      for (i = 1; i < layers.length; i++) {
        layer = layers[i];
        if (layer.locked) {
          if (kind === "family" && refs["i" + i]) return fail("family-locked");
          desired[i] = previous[i];
        } else {
          match = !!selectionMatches(layer, kind, comp, refs);
          if (match && ((mode !== "filter" && mode !== "remove") || previous[i])) matches++;
          // ExtendScript can miscompile chained conditional expressions.
          if (kind === "clear") desired[i] = false;
          else if (kind === "invert") desired[i] = !previous[i];
          else if (mode === "add") desired[i] = previous[i] || match;
          else if (mode === "remove") desired[i] = previous[i] && !match;
          else if (mode === "filter") desired[i] = previous[i] && match;
          else desired[i] = match;
        }
        if (desired[i]) count++;
      }
      if (!matches && kind !== "clear") return fail("no-match");
      // Add first so the entire current selection is never cleared on a partial failure.
      for (var pass = 0; pass < 2; pass++) {
        for (i = 1; i < layers.length; i++) {
          if (previous[i] === desired[i] || desired[i] !== (pass === 0)) continue;
          changed.push(i);
          layers[i].selected = desired[i];
          if (layers[i].selected !== desired[i]) throw new Error("selection-write");
        }
      }
      return JSON.stringify({ok:true, count:count});
    } catch (error) {
      for (i = changed.length - 1; i >= 0; i--) {
        index = changed[i];
        try { layers[index].selected = previous[index]; } catch (ignored) {}
      }
      return fail("selection-failed");
    }
  }

  function runLayerAction(encodedPayload) {
    var payload = decodeLayerActionPayload(encodedPayload);
    var context;
    var result;
    var action;
    var modifier;
    var undoStarted = false;

    if (!payload || typeof payload.action !== "string") {
      return JSON.stringify({ ok: false, reason: "host-error", detail: "invalid-payload" });
    }
    action = payload.action;
    if (
      typeof payload.modifier !== "undefined" &&
      payload.modifier !== "none" &&
      payload.modifier !== "alt" &&
      payload.modifier !== "ctrl" &&
      payload.modifier !== "shift"
    ) {
      return JSON.stringify({ ok: false, reason: "host-error", detail: "invalid-modifier" });
    }
    modifier = payload.modifier || "none";
    if (action === "create-text" && modifier === "alt") {
      return JSON.stringify({ ok: false, reason: "host-error", detail: "text-editor-ui-required" });
    }
    context = getLayerCreationContext();
    if (!context) return JSON.stringify({ ok: false, reason: "no-active-comp" });
    context.languageId = payload.languageId;
    if ((action === "precompose-selected" || action === "unprecompose-selected") && context.selection.length === 0) {
      return JSON.stringify({ ok: false, reason: "no-selected-layer" });
    }
    try {
      app.beginUndoGroup(
        action === "precompose-selected"
          ? "NYAWORKS Precompose"
          : action === "unprecompose-selected"
            ? "NYAWORKS Unprecompose"
            : "NYAWORKS Create Layer"
      );
      undoStarted = true;
      if (action === "create-text") {
        result = createTextLayer(context, getLayerDisplayName("text", context.languageId));
      } else if (action === "create-solid") {
        result = createSolidLayer(context, modifier);
      } else if (action === "create-shape") {
        result = createShapeLayer(context, modifier, payload.extensionRoot);
      } else if (action === "create-adjustment") {
        result = createAdjustmentLayer(context, modifier);
      } else if (action === "create-null") {
        result = createNullLayer(context, modifier);
      } else if (action === "create-camera-rig") {
        result = createCameraRig(context, modifier, payload.extensionRoot);
      } else if (action === "create-light") {
        result = createLightLayer(context, modifier);
      } else if (action === "precompose-selected") {
        result = precomposeSelected(context, modifier);
      } else if (action === "unprecompose-selected") {
        result = unprecomposeSelected(context, modifier);
      } else {
        result = { ok: false, reason: "unsupported-layer-type" };
      }
      app.endUndoGroup();
      undoStarted = false;
      recordLayerOperationFailure(action, result, context);
      return JSON.stringify(result);
    } catch (error) {
      try {
        if (undoStarted) app.endUndoGroup();
      } catch (ignoreUndoClose) {}
      result = {
        ok: false,
        reason: "host-error",
        detail: action === "precompose-selected" ? "precomp-partial-failure" :
          (error && error.toString ? error.toString() : "unknown"),
        diagnostic: error && error.toString ? error.toString() : "unknown"
      };
      recordLayerOperationFailure(action, result, context);
      return JSON.stringify(result);
    }
  }

  function alignmentActionInfo(action) {
    var actions = {
      "left": { axis: "x", edge: "start" },
      "center-x": { axis: "x", edge: "center" },
      "right": { axis: "x", edge: "end" },
      "top": { axis: "y", edge: "start" },
      "center-y": { axis: "y", edge: "center" },
      "bottom": { axis: "y", edge: "end" }
    };
    return actions[action] || null;
  }

  function readCompPoint(layer, point) {
    var result;
    var compPoint = [point[0], point[1], point.length > 2 ? point[2] : 0];
    // AVLayer.sourcePointToComp always receives a two-value source-space
    // point, including when the layer's 3D switch is enabled. Try this stable
    // AE API first; three-value calls can return plausible but wrong results.
    try {
      if (layer && typeof layer.sourcePointToComp === "function") {
        result = layer.sourcePointToComp([point[0], point[1]]);
        if (result && result.length >= 2) return result;
      }
    } catch (ignoreSourcePointToComp2d) {}
    try {
      if (layer && typeof layer.toComp === "function") {
        result = layer.toComp(compPoint);
        if (result && result.length >= 2) return result;
      }
    } catch (ignoreToComp) {}
    // Some older AE builds expose a 2D-only overload for 2D layers.
    try {
      if (layer && !layer.threeDLayer && typeof layer.toComp === "function") {
        result = layer.toComp([point[0], point[1]]);
        if (result && result.length >= 2) return result;
      }
    } catch (ignoreToComp2d) {}
    return null;
  }

  function readFallback2dCompBounds(layer, rect) {
    var transform;
    var anchorProperty;
    var positionProperty;
    var scaleProperty;
    var rotationProperty;
    var anchor;
    var position;
    var scale;
    var rotation;
    var scaleX;
    var scaleY;
    var radians;
    var cos;
    var sin;
    var points;
    var index;
    var localX;
    var localY;
    var x;
    var y;
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;

    // AE can fail to return usable coordinates from toComp/sourcePointToComp
    // for a normal unparented 2D text layer. Reconstruct its comp bounds from
    // sourceRectAtTime plus the layer transform so it remains alignable.
    if (!layer || layer.threeDLayer || layer.parent || !rect) return null;
    try {
      transform = layer.property("ADBE Transform Group");
      anchorProperty = transform && transform.property("ADBE Anchor Point");
      positionProperty = transform && transform.property("ADBE Position");
      scaleProperty = transform && transform.property("ADBE Scale");
      rotationProperty = transform && (
        transform.property("ADBE Rotate Z") || transform.property("ADBE Rotation")
      );

      // Read the direct AVLayer values first. This is the stable path for AE
      // 2025 text layers; matchName lookups remain only as a fallback.
      anchor = readPropertyValue(layer && layer.anchorPoint, null);
      position = readPropertyValue(layer && layer.position, null);
      scale = readPropertyValue(layer && layer.scale, null);
      rotation = readPropertyValue(layer && (layer.rotation || layer.zRotation), null);
      if (!anchor && anchorProperty) anchor = readPropertyValue(anchorProperty, null);
      if (!position && positionProperty) position = readPropertyValue(positionProperty, null);
      if (!scale && scaleProperty) scale = readPropertyValue(scaleProperty, null);
      if (rotation === null && rotationProperty) rotation = readPropertyValue(rotationProperty, 0);

      // Keep alignment usable for AE layer types that omit one optional
      // transform property. A missing scale/rotation means the identity
      // transform, not an unsupported layer. Anchor and position still need
      // to be present because they define the comp-space origin.
      if (!scale || typeof scale.length !== "number" || scale.length < 2) {
        scale = [100, 100];
      }
      if (!isFiniteNumber(Number(rotation))) {
        rotation = 0;
      }
      if (!anchor || !position || anchor.length < 2 || position.length < 2) return null;
      scaleX = Number(scale[0]) / 100;
      scaleY = Number(scale[1]) / 100;
      if (!isFiniteNumber(scaleX) || !isFiniteNumber(scaleY) || !isFiniteNumber(rotation)) return null;
      radians = rotation * Math.PI / 180;
      cos = Math.cos(radians);
      sin = Math.sin(radians);
      points = [
        [Number(rect.left), Number(rect.top)],
        [Number(rect.left) + Number(rect.width), Number(rect.top)],
        [Number(rect.left) + Number(rect.width), Number(rect.top) + Number(rect.height)],
        [Number(rect.left), Number(rect.top) + Number(rect.height)]
      ];
      for (index = 0; index < points.length; index += 1) {
        localX = (points[index][0] - Number(anchor[0])) * scaleX;
        localY = (points[index][1] - Number(anchor[1])) * scaleY;
        x = Number(position[0]) + localX * cos - localY * sin;
        y = Number(position[1]) + localX * sin + localY * cos;
        if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      return {
        left: minX,
        top: minY,
        right: maxX,
        bottom: maxY,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2
      };
    } catch (ignoreFallbackBounds) {
      return null;
    }
  }

  function readDirect2dCompBounds(layer, rect) {
    var anchor;
    var position;
    var scale;
    var rotation;
    var scaleX;
    var scaleY;
    var leftOffset;
    var rightOffset;
    var topOffset;
    var bottomOffset;
    var left;
    var right;
    var top;
    var bottom;

    if (!layer || layer.threeDLayer || layer.parent || !rect) return null;
    anchor = readPropertyValue(layer.anchorPoint, null);
    position = readPropertyValue(layer.position, null);
    scale = readPropertyValue(layer.scale, [100, 100]);
    rotation = readPropertyValue(layer.rotation || layer.zRotation, 0);
    if (!anchor || !position || anchor.length < 2 || position.length < 2) return null;
    if (Math.abs(Number(rotation) || 0) > 0.000001) return null;
    scaleX = Number(scale && scale[0]) / 100;
    scaleY = Number(scale && scale[1]) / 100;
    if (!isFiniteNumber(scaleX) || !isFiniteNumber(scaleY)) return null;
    leftOffset = (Number(rect.left) - Number(anchor[0])) * scaleX;
    rightOffset = (Number(rect.left + rect.width) - Number(anchor[0])) * scaleX;
    topOffset = (Number(rect.top) - Number(anchor[1])) * scaleY;
    bottomOffset = (Number(rect.top + rect.height) - Number(anchor[1])) * scaleY;
    left = Number(position[0]) + Math.min(leftOffset, rightOffset);
    right = Number(position[0]) + Math.max(leftOffset, rightOffset);
    top = Number(position[1]) + Math.min(topOffset, bottomOffset);
    bottom = Number(position[1]) + Math.max(topOffset, bottomOffset);
    if (!isFiniteNumber(left) || !isFiniteNumber(right) || !isFiniteNumber(top) || !isFiniteNumber(bottom)) {
      return null;
    }
    return {
      left: left,
      top: top,
      right: right,
      bottom: bottom,
      centerX: (left + right) / 2,
      centerY: (top + bottom) / 2
    };
  }

  function readCompBounds(layer, time) {
    var rect;
    var fallback;
    var points;
    var index;
    var point;
    var minX;
    var minY;
    var maxX;
    var maxY;

    if (!layer || layer.matchName === "ADBE Camera Layer" || layer.matchName === "ADBE Light Layer") {
      return null;
    }
    rect = readLayerBounds(layer, time);
    if (!rect) return null;
    fallback = readDirect2dCompBounds(layer, rect);
    if (fallback) return fallback;
    // Prefer the deterministic local-transform path for ordinary unparented
    // 2D layers. This avoids the AE 2025 text-layer coordinate conversion
    // failure that previously made every alignment action report
    // "unsupported-layer" even though the layer was valid and selected.
    fallback = readFallback2dCompBounds(layer, rect);
    if (fallback) return fallback;
    points = [
      readCompPoint(layer, [rect.left, rect.top, 0]),
      readCompPoint(layer, [rect.left + rect.width, rect.top, 0]),
      readCompPoint(layer, [rect.left + rect.width, rect.top + rect.height, 0]),
      readCompPoint(layer, [rect.left, rect.top + rect.height, 0])
    ];
    minX = Infinity;
    minY = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    for (index = 0; index < points.length; index += 1) {
      point = points[index];
      if (!point || !isFiniteNumber(Number(point[0])) || !isFiniteNumber(Number(point[1]))) {
        continue;
      }
      minX = Math.min(minX, Number(point[0]));
      minY = Math.min(minY, Number(point[1]));
      maxX = Math.max(maxX, Number(point[0]));
      maxY = Math.max(maxY, Number(point[1]));
    }
    if (!isFiniteNumber(minX) || !isFiniteNumber(minY) || !isFiniteNumber(maxX) || !isFiniteNumber(maxY)) {
      return readFallback2dCompBounds(layer, rect);
    }
    return {
      left: minX,
      top: minY,
      right: maxX,
      bottom: maxY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2
    };
  }

  function unionCompBounds(boundsList) {
    var result;
    var index;
    var bounds;

    if (!boundsList || boundsList.length === 0) return null;
    result = {
      left: Infinity,
      top: Infinity,
      right: -Infinity,
      bottom: -Infinity
    };
    for (index = 0; index < boundsList.length; index += 1) {
      bounds = boundsList[index];
      if (!bounds) continue;
      result.left = Math.min(result.left, bounds.left);
      result.top = Math.min(result.top, bounds.top);
      result.right = Math.max(result.right, bounds.right);
      result.bottom = Math.max(result.bottom, bounds.bottom);
    }
    if (!isFiniteNumber(result.left) || !isFiniteNumber(result.top) ||
        !isFiniteNumber(result.right) || !isFiniteNumber(result.bottom)) {
      return null;
    }
    result.centerX = (result.left + result.right) / 2;
    result.centerY = (result.top + result.bottom) / 2;
    return result;
  }

  function compDeltaToThreeDPositionDelta(layer, positionState, probe, deltaX, deltaY) {
    var oldPosition;
    var before;
    var xValue;
    var yValue;
    var xProbe;
    var yProbe;
    var axisXx;
    var axisXy;
    var axisYx;
    var axisYy;
    var determinant;

    if (
      !layer ||
      !positionState ||
      !probe ||
      typeof layer.sourcePointToComp !== "function"
    ) {
      return null;
    }
    oldPosition = positionState.value.slice(0);
    try {
      before = layer.sourcePointToComp(probe);
      xValue = oldPosition.slice(0);
      xValue[0] += 1;
      setPositionState(positionState, xValue);
      xProbe = layer.sourcePointToComp(probe);

      setPositionState(positionState, oldPosition);
      yValue = oldPosition.slice(0);
      yValue[1] += 1;
      setPositionState(positionState, yValue);
      yProbe = layer.sourcePointToComp(probe);
      setPositionState(positionState, oldPosition);

      if (!before || !xProbe || !yProbe) return null;
      axisXx = Number(xProbe[0]) - Number(before[0]);
      axisXy = Number(xProbe[1]) - Number(before[1]);
      axisYx = Number(yProbe[0]) - Number(before[0]);
      axisYy = Number(yProbe[1]) - Number(before[1]);
      determinant = axisXx * axisYy - axisYx * axisXy;
      if (
        !isFiniteNumber(axisXx) ||
        !isFiniteNumber(axisXy) ||
        !isFiniteNumber(axisYx) ||
        !isFiniteNumber(axisYy) ||
        !isFiniteNumber(determinant) ||
        Math.abs(determinant) < 0.00000001
      ) {
        return null;
      }
      return [
        (axisYy * deltaX - axisYx * deltaY) / determinant,
        (-axisXy * deltaX + axisXx * deltaY) / determinant
      ];
    } catch (ignoreThreeDDelta) {
      try { setPositionState(positionState, oldPosition); } catch (ignoreRestore) {}
      return null;
    }
  }

  function compDeltaToLayerPositionDelta(layer, deltaX, deltaY) {
    var parent;
    var ancestor;
    var origin;
    var unitX;
    var unitY;
    var axisXx;
    var axisXy;
    var axisYx;
    var axisYy;
    var determinant;

    if (!layer || layer.threeDLayer) return null;
    parent = layer.parent;
    if (!parent) return [deltaX, deltaY];
    ancestor = parent;
    while (ancestor) {
      if (ancestor.threeDLayer) return null;
      ancestor = ancestor.parent;
    }
    if (typeof parent.sourcePointToComp !== "function") return null;

    try {
      origin = parent.sourcePointToComp([0, 0]);
      unitX = parent.sourcePointToComp([1, 0]);
      unitY = parent.sourcePointToComp([0, 1]);
      if (!origin || !unitX || !unitY) return null;
      axisXx = Number(unitX[0]) - Number(origin[0]);
      axisXy = Number(unitX[1]) - Number(origin[1]);
      axisYx = Number(unitY[0]) - Number(origin[0]);
      axisYy = Number(unitY[1]) - Number(origin[1]);
      determinant = axisXx * axisYy - axisYx * axisXy;
      if (
        !isFiniteNumber(axisXx) ||
        !isFiniteNumber(axisXy) ||
        !isFiniteNumber(axisYx) ||
        !isFiniteNumber(axisYy) ||
        !isFiniteNumber(determinant) ||
        Math.abs(determinant) < 0.00000001
      ) {
        return null;
      }
      return [
        (axisYy * deltaX - axisYx * deltaY) / determinant,
        (-axisXy * deltaX + axisXx * deltaY) / determinant
      ];
    } catch (ignoreParentDelta) {
      return null;
    }
  }

  function moveLayerByCompDelta(layer, deltaX, deltaY, time) {
    var transform;
    var positionState;
    var position;
    var oldValue;
    var nextValue;
    var positionDelta;
    var rect;
    var probe;
    var errorDetail;

    if (!layer || layer.locked) return "locked-layer";
    if (layer.matchName === "ADBE Camera Layer" || layer.matchName === "ADBE Light Layer") {
      return "unsupported-layer";
    }
    try { transform = layer.property("ADBE Transform Group"); } catch (ignoreTransformGroup) { transform = null; }
    positionState = readPositionState(transform, layer);
    position = positionState && positionState.property;
    if (!positionState || !position) return "unsupported-layer";
    if (position.expressionEnabled || position.numKeys > 0) return "expression-conflict";
    oldValue = positionState.value.slice(0);
    nextValue = oldValue.slice(0);

    try {
      if (layer.threeDLayer) {
        rect = readLayerBounds(layer, time);
        if (!rect) return "unsupported-layer";
        probe = [
          Number(rect.left) + Number(rect.width) / 2,
          Number(rect.top) + Number(rect.height) / 2
        ];
        positionDelta = compDeltaToThreeDPositionDelta(
          layer,
          positionState,
          probe,
          deltaX,
          deltaY
        );
        if (!positionDelta) return "unsupported-layer";
        nextValue[0] += positionDelta[0];
        nextValue[1] += positionDelta[1];
      } else {
        positionDelta = compDeltaToLayerPositionDelta(
          layer,
          deltaX,
          deltaY
        );
        if (!positionDelta) return "unsupported-layer";
        nextValue[0] += positionDelta[0];
        nextValue[1] += positionDelta[1];
      }
      setPositionState(positionState, nextValue);
      return "updated";
    } catch (error) {
      try { setPositionState(positionState, oldValue); } catch (ignoreRestore) {}
      errorDetail = error && error.toString ? error.toString() : "unknown";
      return { reason: "host-error", detail: "position-write:" + errorDetail };
    }
  }

  // For an unparented 2D layer with no rotation, write the exact Position
  // value AE's own Align panel uses. Keeping this path separate avoids a
  // comp-space round trip and fixes the start-edge (left/top) case for text
  // layers whose sourceRect has a non-zero left/top offset.
  function alignUnparented2dLayer(layer, action, target, rect, reference) {
    var transform;
    var positionState;
    var anchor;
    var scale;
    var anchorX;
    var anchorY;
    var scaleX;
    var scaleY;
    var leftOffset;
    var rightOffset;
    var topOffset;
    var bottomOffset;
    var centerOffsetX;
    var centerOffsetY;
    var desired;
    var nextValue;
    var rotation;

    if (!layer || layer.threeDLayer || layer.parent || !rect || !reference) return null;
    try {
      rotation = readPropertyValue(layer.rotation || layer.zRotation, 0);
      if (Math.abs(Number(rotation) || 0) > 0.000001) return null;
      transform = layer.property("ADBE Transform Group");
      positionState = readPositionState(transform, layer);
      anchor = readPropertyValue(layer.anchorPoint, null);
      scale = readPropertyValue(layer.scale, [100, 100]);
      if (!positionState || !anchor || anchor.length < 2) return null;
      anchorX = Number(anchor[0]) || 0;
      anchorY = Number(anchor[1]) || 0;
      scaleX = Number(scale && scale[0]) / 100;
      scaleY = Number(scale && scale[1]) / 100;
      if (!isFiniteNumber(scaleX) || !isFiniteNumber(scaleY)) return null;
      leftOffset = (Number(rect.left) - anchorX) * scaleX;
      rightOffset = (Number(rect.left + rect.width) - anchorX) * scaleX;
      topOffset = (Number(rect.top) - anchorY) * scaleY;
      bottomOffset = (Number(rect.top + rect.height) - anchorY) * scaleY;
      centerOffsetX = (leftOffset + rightOffset) / 2;
      centerOffsetY = (topOffset + bottomOffset) / 2;
      leftOffset = Math.min(leftOffset, rightOffset);
      rightOffset = Math.max(leftOffset, rightOffset);
      topOffset = Math.min(topOffset, bottomOffset);
      bottomOffset = Math.max(topOffset, bottomOffset);
      nextValue = positionState.value.slice(0);
      if (action === "left") {
        desired = target === "selection" ? reference.left : 0;
        nextValue[0] = desired - leftOffset;
      } else if (action === "center-x") {
        desired = target === "selection" ? reference.centerX : Number(reference.right) / 2;
        nextValue[0] = desired - centerOffsetX;
      } else if (action === "right") {
        desired = target === "selection" ? reference.right : Number(reference.right);
        nextValue[0] = desired - rightOffset;
      } else if (action === "top") {
        desired = target === "selection" ? reference.top : 0;
        nextValue[1] = desired - topOffset;
      } else if (action === "center-y") {
        desired = target === "selection" ? reference.centerY : Number(reference.bottom) / 2;
        nextValue[1] = desired - centerOffsetY;
      } else if (action === "bottom") {
        desired = target === "selection" ? reference.bottom : Number(reference.bottom);
        nextValue[1] = desired - bottomOffset;
      } else {
        return null;
      }
      setPositionState(positionState, nextValue);
      return "updated";
    } catch (error) {
      return { reason: "host-error", detail: "direct-position-write:" + (error && error.toString ? error.toString() : "unknown") };
    }
  }

  function calculateAlignmentDelta(info, current, reference) {
    var deltaX = 0;
    var deltaY = 0;

    if (!info || !current || !reference) return null;
    if (info.axis === "x") {
      if (info.edge === "start") {
        deltaX = reference.left - current.left;
      } else if (info.edge === "end") {
        deltaX = reference.right - current.right;
      } else {
        deltaX = reference.centerX - current.centerX;
      }
    } else {
      if (info.edge === "start") {
        deltaY = reference.top - current.top;
      } else if (info.edge === "end") {
        deltaY = reference.bottom - current.bottom;
      } else {
        deltaY = reference.centerY - current.centerY;
      }
    }
    return [deltaX, deltaY];
  }

  function applyLayerAlignment(layers, action, target, time, comp) {
    var info = alignmentActionInfo(action);
    var bounds = [];
    var layerBounds = [];
    var index;
    var current;
    var reference;
    var deltaX;
    var deltaY;
    var delta;
    var result;
    var updatedLayers = 0;
    var firstFailure = null;
    var failureDetail = null;

    if (!info || !comp) return { updatedLayers: 0, reason: "host-error" };
    for (index = 0; index < layers.length; index += 1) {
      current = readCompBounds(layers[index], time);
      layerBounds.push(current);
      if (current) bounds.push(current);
    }
    if (bounds.length === 0) return { updatedLayers: 0, reason: "unsupported-layer" };
    reference = target === "selection"
      ? unionCompBounds(bounds)
      : { left: 0, top: 0, right: Number(comp.width), bottom: Number(comp.height) };
    if (!reference) return { updatedLayers: 0, reason: "host-error" };
    reference.centerX = (reference.left + reference.right) / 2;
    reference.centerY = (reference.top + reference.bottom) / 2;

    for (index = 0; index < layers.length; index += 1) {
      current = layerBounds[index];
      if (!current) {
        if (!firstFailure) {
          firstFailure = "unsupported-layer";
          failureDetail = "bounds:layer=" + String(index + 1) + ";matchName=" + String(layers[index] && layers[index].matchName || "unknown");
        }
        continue;
      }
      result = alignUnparented2dLayer(
        layers[index],
        action,
        target,
        readLayerBounds(layers[index], time),
        reference
      );
      if (result === "updated") {
        updatedLayers += 1;
        continue;
      }
      if (result && result.reason) {
        if (!firstFailure) {
          firstFailure = result.reason;
          failureDetail = result.detail;
        }
        continue;
      }
      delta = calculateAlignmentDelta(info, current, reference);
      if (!delta) {
        if (!firstFailure) firstFailure = "host-error";
        continue;
      }
      deltaX = delta[0];
      deltaY = delta[1];
      result = moveLayerByCompDelta(layers[index], deltaX, deltaY, time);
      if (result === "updated") updatedLayers += 1;
      else if (!firstFailure) {
        firstFailure = typeof result === "string" ? result : result.reason;
        failureDetail = typeof result === "string" ? null : result.detail;
      }
    }
    return { updatedLayers: updatedLayers, reason: firstFailure, detail: failureDetail };
  }

  function paragraphJustificationForAction(action) {
    if (action === "paragraph-left") {
      return ParagraphJustification.LEFT_JUSTIFY;
    }
    if (action === "paragraph-center") {
      return ParagraphJustification.CENTER_JUSTIFY;
    }
    if (action === "paragraph-right") {
      return ParagraphJustification.RIGHT_JUSTIFY;
    }
    return null;
  }

  function applyParagraphAlignment(layers, action) {
    var justification;
    var index;
    var layer;
    var textProperties;
    var documentProperty;
    var documentValue;
    var sourceText;
    var layerComp;
    var textTime;
    var writtenJustification;
    var updatedLayers = 0;
    var firstFailure = null;
    var failureDetail = null;

    justification = paragraphJustificationForAction(action);
    if (justification === null) return { updatedLayers: 0, reason: "host-error" };
    for (index = 0; index < layers.length; index += 1) {
      layer = layers[index];
      if (layer.locked) {
        if (!firstFailure) firstFailure = "locked-layer";
        continue;
      }
      try {
        // `Source Text` is the stable AVLayer alias used by AE's own
        // paragraph controls. Some AE versions expose the nested match-name
        // path but return a stale proxy from it when called through CEP.
        documentProperty = null;
        try { documentProperty = layer.property("Source Text"); } catch (ignoreSourceTextProperty) {}
        if (!documentProperty) {
          textProperties = layer.property("ADBE Text Properties");
          documentProperty = textProperties && textProperties.property("ADBE Text Document");
        }
        if (!documentProperty) {
          if (!firstFailure) firstFailure = "no-text-layer";
          continue;
        }
        layerComp = layer.containingComp || (app.project && app.project.activeItem);
        textTime = layerComp ? layerComp.time : 0;
        documentValue = documentProperty.numKeys && documentProperty.numKeys > 0
          ? documentProperty.valueAtTime(textTime, false)
          : documentProperty.value;
        documentValue.justification = justification;
        if (documentProperty.numKeys && documentProperty.numKeys > 0) {
          documentProperty.setValueAtTime(textTime, documentValue);
        } else {
          documentProperty.setValue(documentValue);
        }
        // AE can return a stale TextDocument proxy on the first write in a CEP
        // host. Read it back and retry at the current time if the paragraph
        // value was not committed.
        try {
          writtenJustification = documentProperty.value.justification;
        } catch (ignoreParagraphReadback) {
          writtenJustification = null;
        }
        if (Number(writtenJustification) !== Number(justification) && documentProperty.setValueAtTime) {
          documentProperty.setValueAtTime(textTime, documentValue);
        }
        updatedLayers += 1;
      } catch (error) {
        if (!firstFailure) {
          firstFailure = "host-error";
          failureDetail = "paragraph-write:" + (error && error.toString ? error.toString() : "unknown");
        }
      }
    }
    return { updatedLayers: updatedLayers, reason: firstFailure, detail: failureDetail };
  }

  function setAlignment(encodedPayload) {
    var payload;
    var action;
    var target;
    var layers;
    var comp;
    var time;
    var result;
    var stage = "decode";

    try {
      payload = decodeSearchPayload(encodedPayload);
      stage = "selection";
      action = payload && payload.action;
      target = payload && payload.target === "selection" ? "selection" : "composition";
      layers = selectedLayers();
      comp = app.project && app.project.activeItem;
      if (!layers || layers.length === 0) {
        return JSON.stringify({ ok: false, reason: "no-selected-layer", detail: "selection:count=0" });
      }
      if (!comp) {
        return JSON.stringify({ ok: false, reason: "host-error", detail: "selection:activeItem=none" });
      }
      if (typeof comp.width !== "number" || typeof comp.height !== "number") {
        return JSON.stringify({ ok: false, reason: "host-error", detail: "selection:activeItem-not-comp" });
      }
      time = comp.time;
      stage = "apply";
      app.beginUndoGroup("NYAWORKS Align");
      if (action === "paragraph-left" || action === "paragraph-center" || action === "paragraph-right") {
        result = applyParagraphAlignment(layers, action);
      } else {
        result = applyLayerAlignment(layers, action, target, time, comp);
      }
      app.endUndoGroup();
      if (!result || result.updatedLayers === 0) {
        return JSON.stringify({
          ok: false,
          reason: (result && result.reason) || "host-error",
          detail: result && result.detail
            ? result.detail
            : "apply:action=" + String(action) + ";target=" + String(target) + ";layers=" + String(layers.length)
        });
      }
      return JSON.stringify({ ok: true, updatedLayers: result.updatedLayers });
    } catch (error) {
      try { app.endUndoGroup(); } catch (ignore) {}
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: "alignment:" + stage + ":" + (error && error.toString ? error.toString() : "unknown")
      });
    }
  }

  function runP0TestAction(encodedPayload) {
    var payload;
    var activeItem;
    var projectName = null;

    try {
      payload = JSON.parse(decodeURIComponent(encodedPayload || ""));
      if (!payload || typeof payload.actionId !== "string") {
        return JSON.stringify({
          ok: false,
          reason: "invalid-payload",
          detail: "Missing actionId"
        });
      }

      activeItem = app.project ? app.project.activeItem : null;
      if (app.project && app.project.file) {
        projectName = app.project.file.name;
      }

      return JSON.stringify({
        ok: true,
        message: "P0 action received",
        data: {
          actionId: payload.actionId,
          aeVersion: app.version,
          projectName: projectName,
          activeItemName: activeItem && activeItem.name ? activeItem.name : null
        }
      });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        reason: "host-error",
        detail: error && error.toString ? error.toString() : "unknown"
      });
    }
  }

  $.global.NYAWORKS = {
    version: "0.2.2",
    getHostInfo: getHostInfo,
    openDataDirectory: openDataDirectory,
    getCurrentResourceSources: getCurrentResourceSources,
    scanResourceSource: scanResourceSource,
    chooseResourceDirectory: chooseResourceDirectory
    ,openResourceDirectory: openResourceDirectory
    ,revealResourceFile: revealResourceFile
    ,openResourceFile: openResourceFile
    ,reloadHostScript: reloadHostScript
    ,setTextEditorAppearance: setTextEditorAppearance
    ,getTextEditorAppearance: getTextEditorAppearance
    ,getCurrentEffects: getCurrentEffects
    ,runSearchScript: runSearchScript
    ,applySearchPreset: applySearchPreset
    ,applyResourceExpression: applyResourceExpression
    ,addSearchEffect: addSearchEffect
    ,setAnchorPoint: setAnchorPoint
    ,getActionContext: getActionContext
    ,runLayerSelection: runLayerSelection
    ,runLayerTool: runLayerTool
    ,runLayerRename: runLayerRename
    ,runLayerLocks: runLayerLocks
    ,runLayerAction: runLayerAction
    ,getHostRevision: getHostRevision
    ,getLastShapePseudoTrace: getLastShapePseudoTrace
    ,readSelectedTextLayer: readSelectedTextLayer
    ,applyTextLayerEdit: applyTextLayerEdit
    ,createTextLayerFromEditor: createTextLayerFromEditor
    ,setAlignment: setAlignment
    ,runP0TestAction: runP0TestAction
  };
}());
