import {
  ArrowsClockwise,
  BracketsCurly,
  CaretDown,
  CaretRight,
  DotsThree,
  FileCode,
  FolderOpen,
  FolderSimple,
  PencilSimple,
  Plus,
  Power,
  SlidersHorizontal,
  Trash
} from "@phosphor-icons/react";
import { useMemo, useState, type ReactNode } from "react";
import {
  CompactActionMenu,
  type CompactActionMenuItem
} from "../components/CompactActionMenu";
import {
  SettingSelect,
  type SettingSelectOption
} from "../components/SettingSelect";
import { TextInputDialog } from "../components/TextInputDialog";
import { useLanguage } from "../i18n/LanguageProvider";
import { useToast } from "../notifications/ToastProvider";
import { useResources } from "../resources/ResourceProvider";
import { buildResourceFolderTree } from "../resources/resourceOperations";
import type {
  CustomResourceType,
  IndexedResource,
  ResourceFolderNode,
  ResourceSource,
  ResourceType
} from "../resources/types";

type SourceDialog =
  | { mode: "add" }
  | { mode: "edit"; source: ResourceSource }
  | null;

type SourceFilterType = "all" | CustomResourceType;

function ResourceTypeIcon({ type }: { type: ResourceType }) {
  if (type === "preset") {
    return <SlidersHorizontal aria-hidden="true" weight="regular" />;
  }

  if (type === "expression") {
    return <BracketsCurly aria-hidden="true" weight="regular" />;
  }

  return <FileCode aria-hidden="true" weight="regular" />;
}

export function ResourceSettingsPanel() {
  const { copy } = useLanguage();
  const { toast } = useToast();
  const labels = copy.settings.resources;
  const {
    hostStatus,
    sources,
    resources,
    refreshingSourceIds,
    refreshAllSources,
    refreshSource,
    chooseDirectory,
    openSourceDirectory,
    addCustomSource,
    updateCustomSource,
    useResource,
    removeCustomSource
  } = useResources();
  const [sourceType, setSourceType] = useState<CustomResourceType>("script");
  const [sourceFilter, setSourceFilter] = useState<SourceFilterType>("all");
  const [expandedSourceIds, setExpandedSourceIds] = useState<string[]>([]);
  const [expandedFolderPaths, setExpandedFolderPaths] = useState<string[]>([]);
  const [menuSourceId, setMenuSourceId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<SourceDialog>(null);
  const [draftName, setDraftName] = useState("");
  const [draftPath, setDraftPath] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [directoryMessage, setDirectoryMessage] = useState<string | null>(null);
  const [usingResourceIds, setUsingResourceIds] = useState<string[]>([]);

  const typeOptions: readonly SettingSelectOption<CustomResourceType>[] = useMemo(
    () => [
      { value: "script", label: labels.sourceTypes.script },
      { value: "preset", label: labels.sourceTypes.preset },
      { value: "expression", label: labels.sourceTypes.expression }
    ],
    [labels.sourceTypes]
  );
  const sourceFilterOptions: readonly SettingSelectOption<SourceFilterType>[] = useMemo(
    () => [
      { value: "all", label: copy.resources.allTypes },
      ...typeOptions
    ],
    [copy.resources.allTypes, typeOptions]
  );
  const currentAeSources = sources.filter((source) => source.kind === "ae-default");
  const customSources = sources.filter(
    (source) =>
      source.kind === "custom" &&
      (sourceFilter === "all" || source.resourceType === sourceFilter)
  );
  const isRefreshing = refreshingSourceIds.length > 0;
  const resourcesBySource = useMemo(() => {
    const grouped = new Map<string, IndexedResource[]>();

    for (const resource of resources) {
      const sourceResources = grouped.get(resource.sourceId) ?? [];
      sourceResources.push(resource);
      grouped.set(resource.sourceId, sourceResources);
    }

    for (const sourceResources of grouped.values()) {
      sourceResources.sort((left, right) =>
        left.relativePath.localeCompare(right.relativePath)
      );
    }

    return grouped;
  }, [resources]);

  async function useIndexedResource(resource: IndexedResource) {
    if (usingResourceIds.includes(resource.id)) {
      return;
    }

    setUsingResourceIds((current) => [...current, resource.id]);
    try {
      const result = await useResource(resource.id);

      if (result.ok) {
        toast.success(`${copy.resources.useSuccess}: ${resource.name}`);
        return;
      }

      const message =
        result.reason === "no-selected-layer"
          ? copy.resources.noSelectedLayer
          : result.reason === "no-selected-property"
            ? copy.resources.noSelectedProperty
            : result.reason === "empty-expression"
              ? copy.resources.emptyExpression
              : result.reason === "invalid-resource"
                ? copy.resources.invalidResource
                : result.reason === "unavailable"
                  ? copy.resources.hostActionUnavailable
                  : copy.resources.useFailed;
      toast.error(message);
    } finally {
      setUsingResourceIds((current) =>
        current.filter((candidate) => candidate !== resource.id)
      );
    }
  }

  function toggleSourceExpansion(sourceId: string) {
    setExpandedSourceIds((current) =>
      current.includes(sourceId)
        ? current.filter((candidate) => candidate !== sourceId)
        : [...current, sourceId]
    );
  }

  function openAddDialog() {
    setDraftName("");
    setDraftPath("");
    setDraftError(null);
    setDirectoryMessage(null);
    setDialog({ mode: "add" });
  }

  function openEditDialog(source: ResourceSource) {
    setSourceType(
      source.resourceType === "script" ||
        source.resourceType === "preset" ||
        source.resourceType === "expression"
        ? source.resourceType
        : "script"
    );
    setDraftName(source.name);
    setDraftPath(source.path);
    setDraftError(null);
    setDirectoryMessage(null);
    setDialog({ mode: "edit", source });
  }

  async function requestDirectory() {
    const result = await chooseDirectory();

    if (result.status === "selected" && result.path) {
      setDraftPath(result.path);
      setDirectoryMessage(null);
      return;
    }

    if (result.status === "unavailable") {
      setDirectoryMessage(labels.directoryUnavailable);
    }
  }

  function saveSource() {
    if (!dialog) {
      return;
    }

    if (!draftName.trim()) {
      setDraftError(labels.sourceNameRequired);
      return;
    }

    if (!draftPath) {
      setDirectoryMessage(labels.directoryNotSelected);
      return;
    }

    if (dialog.mode === "add") {
      void addCustomSource({
        name: draftName,
        path: draftPath,
        resourceType: sourceType
      });
    } else {
      void updateCustomSource(dialog.source.id, {
        name: draftName,
        path: draftPath,
        resourceType: sourceType
      });
    }

    setDialog(null);
  }

  function sourceActions(source: ResourceSource): readonly CompactActionMenuItem[] {
    const shared: CompactActionMenuItem[] = [
      {
        id: "refresh",
        label: labels.refreshSource,
        icon: ArrowsClockwise,
        disabled:
          refreshingSourceIds.includes(source.id) ||
          hostStatus !== "connected" ||
          !source.enabled,
        onSelect: () => void refreshSource(source.id)
      },
      {
        id: "open-directory",
        label: labels.openDirectory,
        icon: FolderOpen,
        onSelect: () => {
          void openSourceDirectory(source.id).then((result) => {
            if (!result.ok) {
              toast.error(
                result.detail
                  ? `${labels.directoryOpenFailed}: ${result.detail}`
                  : labels.directoryOpenFailed
              );
            }
          });
        }
      }
    ];

    if (source.kind === "ae-default") {
      return shared;
    }

    return [
      ...shared,
      {
        id: "edit",
        label: labels.editSourceTitle,
        icon: PencilSimple,
        onSelect: () => openEditDialog(source)
      },
      {
        id: "enabled",
        label: source.enabled ? labels.disableSource : labels.enableSource,
        icon: Power,
        onSelect: () =>
          void updateCustomSource(source.id, { enabled: !source.enabled })
      },
      {
        id: "remove",
        label: labels.removeSource,
        icon: Trash,
        danger: true,
        onSelect: () => removeCustomSource(source.id)
      }
    ];
  }

  function renderSource(source: ResourceSource) {
    const expanded = expandedSourceIds.includes(source.id);
    const sourceResources = resourcesBySource.get(source.id) ?? [];
    const sourceResourceById = new Map(
      sourceResources.map((resource) => [resource.id, resource])
    );
    const folderTree = buildResourceFolderTree(sourceResources);

    function renderResource(resource: IndexedResource, depth: number) {
      const isUsing = usingResourceIds.includes(resource.id);
      const disabled =
        hostStatus !== "connected" || !source.enabled || isUsing;

      return (
        <div
          className="resource-source-item"
          data-resource-id={resource.id}
          data-resource-type={resource.resourceType}
          data-depth={depth}
          key={resource.id}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          onDoubleClick={() => {
            if (!disabled) {
              void useIndexedResource(resource);
            }
          }}
          onKeyDown={(event) => {
            if (!disabled && event.key === "Enter") {
              event.preventDefault();
              void useIndexedResource(resource);
            }
          }}
        >
          <ResourceTypeIcon type={resource.resourceType} />
          <strong className="resource-source-item__name">
            {resource.name}
          </strong>
        </div>
      );
    }

    function renderFolder(node: ResourceFolderNode, depth: number): ReactNode {
      const folderExpanded = expandedFolderPaths.includes(`${source.id}:${node.path}`);
      const folderKey = `${source.id}:${node.path}`;
      return (
        <div className="resource-source-folder" data-depth={depth} key={node.path}>
          <div
            className="resource-source-folder__label"
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            role="button"
            tabIndex={0}
            aria-expanded={folderExpanded}
            onClick={() =>
              setExpandedFolderPaths((current) =>
                current.includes(folderKey)
                  ? current.filter((candidate) => candidate !== folderKey)
                  : [...current, folderKey]
              )
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setExpandedFolderPaths((current) =>
                  current.includes(folderKey)
                    ? current.filter((candidate) => candidate !== folderKey)
                    : [...current, folderKey]
                );
              }
            }}
          >
            {folderExpanded ? (
              <CaretDown aria-hidden="true" weight="bold" />
            ) : (
              <CaretRight aria-hidden="true" weight="bold" />
            )}
            <FolderSimple aria-hidden="true" weight="regular" />
            <span>{node.name}</span>
          </div>
          {folderExpanded ? (
            <>
              {node.resourceIds.map((resourceId) => {
                const resource = sourceResourceById.get(resourceId);
                return resource ? renderResource(resource, depth + 1) : null;
              })}
              {node.children.map((child) => renderFolder(child, depth + 1))}
            </>
          ) : null}
        </div>
      );
    }

    const rootResources = sourceResources.filter(
      (resource) => !resource.relativePath.includes("/")
    );

    return (
      <article
        className="resource-source-row"
        data-enabled={source.enabled ? "true" : "false"}
        data-status={source.status}
        data-source-kind={source.kind}
        key={source.id}
      >
        <button
          className="resource-source-row__summary"
          type="button"
          aria-expanded={expanded}
          onClick={() => toggleSourceExpansion(source.id)}
        >
          {expanded ? (
            <CaretDown aria-hidden="true" weight="bold" />
          ) : (
            <CaretRight aria-hidden="true" weight="bold" />
          )}
          <span className="resource-source-row__name">{source.name}</span>
          <span className="resource-source-row__type">
            {copy.resources.typeLabels[source.resourceType]}
          </span>
        </button>
        <div className="resource-source-row__actions">
          <button
            className="resource-source-row__menu-button"
            type="button"
            aria-label={labels.sourceActions}
            title={labels.sourceActions}
            data-tooltip-single-line="true"
            onClick={() =>
              setMenuSourceId((current) => (current === source.id ? null : source.id))
            }
          >
            <DotsThree aria-hidden="true" weight="bold" />
          </button>
          <CompactActionMenu
            ariaLabel={labels.sourceActions}
            open={menuSourceId === source.id}
            items={sourceActions(source)}
            onClose={() => setMenuSourceId(null)}
          />
        </div>
        {expanded ? (
          <div className="resource-source-row__expanded">
            <div
              className="resource-source-row__resources"
              aria-label={source.name}
            >
              {sourceResources.length > 0 ? (
                <>
                  {rootResources.map((resource) => renderResource(resource, 0))}
                  {folderTree.map((node) => renderFolder(node, 0))}
                </>
              ) : (
                <p className="resource-source-row__empty">
                  {copy.resources.noIndexedResources}
                </p>
              )}
            </div>
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <div className="resource-settings">
      <header className="resource-settings__header">
        <div>
          <h2>{copy.settings.tabs.resources}</h2>
          {hostStatus !== "connected" ? (
            <p role="status">
              {hostStatus === "error" ? labels.hostError : labels.hostUnavailable}
            </p>
          ) : null}
        </div>
        <button
          className="resource-settings__refresh-button"
          type="button"
          disabled={
            isRefreshing ||
            hostStatus !== "connected" ||
            !sources.some((source) => source.enabled)
          }
          onClick={() => void refreshAllSources()}
        >
          <ArrowsClockwise aria-hidden="true" weight="regular" />
          {isRefreshing ? labels.updatingIndex : labels.updateIndex}
        </button>
      </header>

      <section className="resource-settings__section" aria-labelledby="current-ae-sources">
        <div className="resource-settings__section-heading">
          <FolderOpen aria-hidden="true" weight="regular" />
          <h3 id="current-ae-sources">{labels.currentAeSources}</h3>
        </div>
        <div className="resource-settings__source-list">
          {currentAeSources.length > 0 ? (
            currentAeSources.map(renderSource)
          ) : (
            <p className="resource-settings__empty">{labels.noCurrentAeSources}</p>
          )}
        </div>
      </section>

      <section className="resource-settings__section" aria-labelledby="custom-resource-sources">
        <div className="resource-settings__section-heading resource-settings__section-heading--actions">
          <div>
            <FolderOpen aria-hidden="true" weight="regular" />
            <h3 id="custom-resource-sources">{labels.mySources}</h3>
          </div>
          <div className="resource-settings__add-controls">
            <SettingSelect
              ariaLabel={labels.sourceType}
              value={sourceFilter}
              options={sourceFilterOptions}
              onChange={setSourceFilter}
            />
            <button type="button" onClick={openAddDialog}>
              <Plus aria-hidden="true" weight="regular" />
              {labels.addSource}
            </button>
          </div>
        </div>
        <div className="resource-settings__source-list">
          {customSources.length > 0 ? (
            customSources.map(renderSource)
          ) : (
            <p className="resource-settings__empty">{labels.noCustomSources}</p>
          )}
        </div>
      </section>

      {dialog ? (
        <TextInputDialog
          title={dialog.mode === "add" ? labels.newSourceTitle : labels.editSourceTitle}
          value={draftName}
          placeholder={labels.sourceNamePlaceholder}
          maxLength={48}
          error={draftError}
          confirmLabel={dialog.mode === "add" ? labels.addAction : labels.saveAction}
          cancelLabel={labels.cancelAction}
          onValueChange={(value) => {
            setDraftName(value);
            setDraftError(null);
          }}
          onConfirm={saveSource}
          onCancel={() => setDialog(null)}
        >
          {dialog.mode === "edit" ? (
            <SettingSelect
              ariaLabel={labels.sourceType}
              value={sourceType}
              options={typeOptions}
              onChange={setSourceType}
            />
          ) : null}
          <div className="resource-directory-picker">
            <span>{draftPath || labels.directoryNotSelected}</span>
            <button type="button" onClick={() => void requestDirectory()}>
              <FolderOpen aria-hidden="true" weight="regular" />
              {labels.chooseDirectory}
            </button>
          </div>
          {directoryMessage ? (
            <span className="nyaworks-field-error" role="status">
              {directoryMessage}
            </span>
          ) : null}
        </TextInputDialog>
      ) : null}
    </div>
  );
}
