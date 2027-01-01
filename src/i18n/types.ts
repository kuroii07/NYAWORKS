import type { DensityId } from "../density/types";
import type {
  MotionPreference,
  SettingsTabId
} from "../settings/types";
import type { AiRequestErrorCode } from "../aiSettings/providerAdapters";
import type {
  ResourceCommandFailureReason,
  ResourceCommandLabelKey
} from "../resources/resourceCommands";
import type { LayerActionModifier } from "../actions/layerActionTypes";

export type LayerToolId =
  | "textLayer"
  | "solidLayer"
  | "shapeLayer"
  | "adjustmentLayer"
  | "precompose"
  | "unprecompose"
  | "camera"
  | "light"
  | "nullObject";

export type ToolId =
  | import("../homeLayouts/layerShortcuts").LayerShortcutId
  | LayerToolId
  | "allLayers"
  | "textLayers"
  | "solidLayers"
  | "shapeLayers"
  | "adjustmentLayers"
  | "cameraLayers"
  | "lightLayers"
  | "nullLayers"
  | "invertSelection"
  | "newProjectFolder"
  | "organizeProject"
  | "duplicateComp"
  | "packageLayers"
  | "fitComp"
  | "findFootage"
  | "removeUnused"
  | "duplicateLayer"
  | "linkParent"
  | "unlinkParent"
  | "moveUp"
  | "moveDown"
  | "reverseOrder"
  | "soloLayers"
  | "addKeyframe"
  | "graphEditor"
  | "steppedAnimation"
  | "loopAnimation"
  | "sequenceAnimation"
  | "timeOffset"
  | "easingControl"
  | "newText"
  | "textLayout"
  | "splitText"
  | "rectangle"
  | "circle"
  | "star"
  | "path"
  | "effects"
  | "adjust"
  | "quickPreset"
  | "layerStyles"
  | "linkEffects"
  | "audioResponse"
  | "moreTools";

export type ToolGroupId =
  | "favorites"
  | "compositionProject"
  | "layerActions"
  | "animationTime"
  | "textShapes"
  | "effectsPresets";

export type SpatialPositionId =
  | "top-left"
  | "top"
  | "top-right"
  | "left"
  | "center"
  | "right"
  | "bottom-left"
  | "bottom"
  | "bottom-right";

export interface AiSettingsCopy {
  currentDefault: string;
  noDefault: string;
  noDefaultHint: string;
  connected: string;
  failed: string;
  unverified: string;
  unconfigured: string;
  needsKey: string;
  dirty: string;
  aiServices: string;
  customConnections: string;
  noCustomConnections: string;
  addCustomConnection: string;
  customConnectionActions: string;
  connectionActions: string;
  setAsDefault: string;
  rename: string;
  duplicate: string;
  enable: string;
  disable: string;
  delete: string;
  clearConfiguration: string;
  restoreEndpoint: string;
  configuration: string;
  apiKey: string;
  apiKeyPlaceholder: string;
  savedKeyPlaceholder: string;
  showApiKey: string;
  hideApiKey: string;
  clearApiKey: string;
  baseUrl: string;
  model: string;
  modelPlaceholder: string;
  modelExample: string;
  refreshModels: string;
  enabled: string;
  testConnection: string;
  saveConfiguration: string;
  saved: string;
  sessionOnly: string;
  globalDefaultModel: string;
  modelRouting: string;
  chat: string;
  expression: string;
  script: string;
  chatModel: string;
  expressionModel: string;
  scriptModel: string;
  inherit: string;
  generation: string;
  creativity: string;
  outputLength: string;
  outputShort: string;
  outputMedium: string;
  outputLong: string;
  streaming: string;
  timeout: string;
  retry: string;
  privacy: string;
  saveHistory: string;
  includeAeContext: string;
  clearHistory: string;
  clearAll: string;
  localOnly: string;
  newConnectionTitle: string;
  editConnectionTitle: string;
  connectionName: string;
  connectionNamePlaceholder: string;
  protocol: string;
  protocolValue: string;
  baseUrlPlaceholder: string;
  createAndSave: string;
  save: string;
  cancel: string;
  nameRequired: string;
  nameDuplicate: string;
  invalidUrl: string;
  modelsLoaded: (count: number) => string;
  connectionOk: string;
  missingKey: string;
  missingModel: string;
  requestErrors: Record<AiRequestErrorCode, string>;
  unsavedTitle: string;
  unsavedBody: string;
  saveAndContinue: string;
  discardAndContinue: string;
  deleteTitle: string;
  deleteBody: string;
  confirmDelete: string;
  clearAllTitle: string;
  clearAllBody: string;
  confirmClearAll: string;
  historyCleared: string;
  selectSavedConnection: string;
}

export interface UiCopy {
  navigationAria: string;
  navigation: {
    home: string;
    ai: string;
    projects: string;
    compositions: string;
    layers: string;
    animation: string;
    text: string;
    shapes: string;
    effects: string;
    media: string;
    resources: string;
  };
  topbar: {
    whatsNewAria: string;
    whatsNewTitle: string;
    languageAria: string;
    languageTitle: string;
    settingsAria: string;
    settingsTitle: string;
    themeAria: string;
    themeTitle: string;
    themeHeading: string;
    devReloadAria: string;
    devReloadTitle: string;
    devReloadFailed: string;
  };
  languageMenu: {
    heading: string;
  };
  toastRegion: string;
  toastClose: string;
  home: {
    searchPlaceholder: string;
    searchAria: string;
    searchEmpty: string;
    searchNoResults: string;
    searchEffectsLoading: string;
    searchEffectsUnavailable: string;
    searchRefreshEffects: string;
    searchKindLabels: {
      tool: string;
      script: string;
      preset: string;
      effect: string;
      expression: string;
    };
    brandBanner: string;
    bannerLead: string;
    bannerAccent: string;
    bannerSubtitle: string;
    bannerToolEyebrow: string;
    bannerReset: string;
    shortcutHeading: string;
    edit: string;
    editAria: string;
    editTitle: string;
    quickToolsAria: string;
    createPanelTitle: string;
    selectPanelTitle: string;
    spacePanelTitle: string;
    alignPanelTitle: string;
    createSwitchAria: string;
    anchorSwitchAria: string;
    selectGridAria: string;
    anchorGridAria: string;
    alignGridAria: string;
    anchorLabel: string;
    alignLabel: string;
    spatialPositionLabels: Record<SpatialPositionId, string>;
    alignPositionLabels: Record<SpatialPositionId, string>;
    plannedAriaSuffix: string;
    plannedTitleSuffix: string;
    layerActionTooltips: Record<LayerToolId, string>;
    textLayerDialog: {
      title: string;
      read: string;
      apply: string;
      create: string;
      close: string;
      placeholder: string;
      idleStatus: string;
      noTarget: string;
      targetLabel: string;
      readSuccess: string;
      dirtyStatus: string;
      applySuccess: string;
      createSuccess: string;
      processing: string;
      emptyText: string;
      noActiveComp: string;
      selectOneLayer: string;
      selectTextLayer: string;
      invalidTarget: string;
      unavailable: string;
      hostError: string;
    };
    layerActionMenuDefault: string;
    layerActionVariantLabels: Partial<
      Record<LayerToolId, Partial<Record<LayerActionModifier, string>>>
    >;
    layerFeedback: {
      nullUnsafeSelection: string;
      nullUnsafeTransform: string;
      nullPositionUnavailable: string;
      nullCreateFailed: string;
      nullRollbackFailed: string;
      shapeControlsEnglish: string;
      cameraControlsEnglish: string;
      pseudoTemplateLocaleUnavailable: string;
      pseudoTemplateMissing: string;
      pseudoEffectFallback: string;
      noActiveComp: string;
      noSelectedLayer: string;
      invalidSelection: string;
      unsupportedLayerType: string;
      unsupportedPrecomp: string;
      unsafeUnprecompose: string;
      precompCropUnsupported: string;
      precompCropUnavailable: string;
      precompIncompleteParentGroup: string;
      precompIndividualDependency: string;
      precompPartialFailure: string;
      unprecomposeFailed: string;
      unprecomposeRollbackFailed: string;
      lightCreateFailed: string;
      lightRollbackFailed: string;
      unavailable: string;
      hostError: string;
    };
    anchorFeedback: {
      success: (updatedLayers: number, threeDLayers: number) => string;
      noSelectedLayer: string;
      lockedLayer: string;
      unsupportedLayer: string;
      expressionConflict: string;
      unavailable: string;
      hostError: string;
    };
    alignmentFeedback: {
      noSelectedLayer: string;
      noTextLayer: string;
      lockedLayer: string;
      unsupportedLayer: string;
      expressionConflict: string;
      unavailable: string;
      hostError: string;
    };
    toolGroupsAria: string;
    groupTitles: Record<ToolGroupId, string>;
    toolLabels: Record<ToolId, string>;
  };
  placeholder: {
    ai: string;
    projects: string;
    compositions: string;
    layers: string;
    animation: string;
    text: string;
    shapes: string;
    effects: string;
    media: string;
    resources: string;
    settings: string;
    heading: string;
    body: string;
    currentTheme: string;
  };
  resources: {
    title: string;
    searchPlaceholder: string;
    searchAria: string;
    typeFilterAria: string;
    sourceFilterAria: string;
    sortAria: string;
    allTypes: string;
    allSources: string;
    allResources: string;
    recent: string;
    sortByName: string;
    sortByRecent: string;
    sortByFavorite: string;
    sources: string;
    categories: string;
    indexStatus: string;
    cachedIndex: string;
    noResults: string;
    typeLabels: Record<"script" | "panel" | "startup" | "preset" | "expression", string>;
    favorite: string;
    unfavorite: string;
    copyPath: string;
    revealSource: string;
    refreshSource: string;
    commandMenuAria: string;
    commandLabels: Record<ResourceCommandLabelKey, string>;
    commandFailures: Record<ResourceCommandFailureReason, string>;
    favoriteSuccess: string;
    unfavoriteSuccess: string;
    copySuccess: string;
    revealSuccess: string;
    openSuccess: string;
    refreshSuccess: string;
    presetApplied: string;
    expressionApplied: string;
    infoTitle: string;
    infoName: string;
    infoType: string;
    infoSource: string;
    infoPath: string;
    infoModified: string;
    infoFavorite: string;
    infoFavoriteYes: string;
    infoFavoriteNo: string;
    infoUnknownDate: string;
    closeInfo: string;
    hostActionUnavailable: string;
    useSuccess: string;
    useFailed: string;
    noSelectedLayer: string;
    noSelectedProperty: string;
    emptyExpression: string;
    invalidResource: string;
    noIndexedResources: string;
  };
  settings: {
    navigationAria: string;
    tabs: Record<SettingsTabId, string>;
    general: {
      generalSection: string;
      startupPage: string;
      homePage: string;
      rememberLastPage: string;
      autoCheckUpdates: string;
      density: string;
      densityOptions: Record<DensityId, string>;
      interactionSection: string;
      tooltips: string;
      tooltipDelay: string;
      motion: string;
      motionOptions: Record<MotionPreference, string>;
      showWhatsNew: string;
      confirmDangerousActions: string;
      appearanceSection: string;
      appearanceMode: string;
      appearanceOptions: Record<import("../theme/types").AppearanceMode, string>;
      currentTheme: string;
      currentLanguage: string;
      interfaceBrightness: string;
      homeBanner: string;
      resetAllSettings: string;
      resetAction: string;
      resetDialogTitle: string;
      resetDialogBody: string;
      resetConfirm: string;
      resetCancel: string;
      autoSaveNote: string;
    };
    home: {
      layoutNames: {
        creativeGeneral: string;
      };
      layoutSection: string;
      customLayout: string;
      currentLayout: string;
      newLayout: string;
      layoutActions: string;
      createLayoutTitle: string;
      createLayoutDescription: string;
      layoutName: string;
      layoutNamePlaceholder: string;
      createFromCurrent: string;
      createBlank: string;
      createAction: string;
      copyLayout: string;
      renameLayout: string;
      deleteLayout: string;
      builtInLayout: string;
      nameRequired: string;
      nameDuplicate: string;
      editLayout: string;
      finishEditing: string;
      toolGroupsSection: string;
      toolGroupsDescription: string;
      newGroup: string;
      groupActions: string;
      renameGroup: string;
      changeGroupIcon: string;
      duplicateGroup: string;
      deleteGroup: string;
      defaultGroupName: string;
      groupNamePlaceholder: string;
      selectIcon: string;
      selectTool: string;
      replaceTool: string;
      removeTool: string;
      emptySlot: string;
      saveAction: string;
      deleteLayoutTitle: string;
      deleteLayoutBody: string;
      deleteLayoutConfirm: string;
      deleteGroupTitle: string;
      deleteGroupBody: string;
      deleteGroupConfirm: string;
      groupIconLabels: {
        folder: string;
        layers: string;
        curve: string;
        text: string;
        effects: string;
        project: string;
        camera: string;
        shape: string;
        media: string;
        sparkle: string;
      };
      moveUp: string;
      moveDown: string;
      showGroup: string;
      showTool: string;
      expandGroup: string;
      collapseGroup: string;
      importLayout: string;
      exportLayout: string;
      importSuccess: string;
      importError: string;
      gridDefaultsSection: string;
      showQuickPanels: string;
      rememberPanelModes: string;
      createSelectDefault: string;
      anchorAlignDefault: string;
      create: string;
      select: string;
      anchor: string;
      align: string;
      resetHomeSettings: string;
      resetAction: string;
      resetDialogTitle: string;
      resetDialogBody: string;
      resetConfirm: string;
      resetCancel: string;
      autoSaveNote: string;
    };
    resources: {
      currentAeSources: string;
      mySources: string;
      updateIndex: string;
      updatingIndex: string;
      hostUnavailable: string;
      hostError: string;
      sourceStatus: string;
      sourceCount: string;
      sourcePath: string;
      sourceVersion: string;
      lastScanned: string;
      neverScanned: string;
      noCurrentAeSources: string;
      noCustomSources: string;
      sourceDisabled: string;
      sourceActions: string;
      addSource: string;
      sourceType: string;
      sourceTypes: Record<"script" | "preset" | "expression", string>;
      newSourceTitle: string;
      editSourceTitle: string;
      sourceName: string;
      sourceNamePlaceholder: string;
      sourceNameRequired: string;
      chooseDirectory: string;
      directoryNotSelected: string;
      directoryUnavailable: string;
      addAction: string;
      saveAction: string;
      cancelAction: string;
      refreshSource: string;
      openDirectory: string;
      directoryOpenFailed: string;
      enableSource: string;
      disableSource: string;
      removeSource: string;
      status: Record<"ready" | "scanning" | "missing" | "error" | "unavailable", string>;
    };
    ai: AiSettingsCopy;
    about: {
      productTagline: string;
      developmentBadge: string;
      productSection: string;
      version: string;
      extensionId: string;
      supportedLanguages: string;
      supportedLanguagesValue: string;
      updateSection: string;
      updateChannel: string;
      updateChannelValue: string;
      automaticUpdates: string;
      automaticUpdatesValue: string;
      openRepository: string;
      compatibilitySection: string;
      afterEffects: string;
      currentAfterEffects: string;
      hostDisconnected: string;
      runtime: string;
      hostVerification: string;
      hostVerificationValue: string;
      licensingSection: string;
      licenseStatus: string;
      licenseNotConfigured: string;
      licenseType: string;
      licenseTypePending: string;
      currentDevice: string;
      deviceUnavailable: string;
      purchaseLicense: string;
      activateLicense: string;
      manageDevices: string;
      helpSection: string;
      documentation: string;
      videoTutorials: string;
      feedback: string;
      officialWebsite: string;
      diagnosticsSection: string;
      exportDiagnostics: string;
      openDataDirectory: string;
      privacyPolicy: string;
      openSourceLicenses: string;
      userAgreement: string;
      notConfiguredAction: string;
      hostOnlyAction: string;
      privacySection: string;
      localPreferences: string;
      localPreferencesValue: string;
      aiData: string;
      aiDataValue: string;
      thanksSection: string;
      thanksBody: string;
    };
    comingSoon: {
      heading: string;
      body: string;
    };
  };
  whatsNew: {
    title: string;
    history: string;
    showOlder: string;
    hideOlder: string;
    version: string;
    releaseDate: string;
    features: string;
    improvements: string;
    fixes: string;
    close: string;
  };
  updateDialog: {
    title: string;
    currentVersion: string;
    availableVersion: string;
    summaryFallback: string;
    update: string;
    notNow: string;
  };
}
