import { EditOutlined, SaveOutlined } from "@ant-design/icons";
import { TaskType } from "@saltbox/saltbox-core-api-client";
import {
  ErrorZone,
  FilterToggleButton,
  generateIdsForQuery,
  Modal,
  notify,
  notifyAppError,
  PageHeader,
  resolvePluginLocalizedLabel,
  runMutation,
  SettingsDropdown,
  useFiltersToggle,
} from "@saltbox/saltbox-frontend-common";
import { Flex, Tabs } from "antd";
import { observer } from "mobx-react-lite";
import {
  ComponentProps,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import Parcel from "single-spa-react/parcel";

import {
  CollectionExtraDataTab,
  EXTRA_DATA_CATEGORY_QUERY_PARAM,
} from "saltbox-core/features/collection-extra-data";
import {
  dashboardStore,
  MinionsDashboardAddBlockModal,
  toDashboardFieldOption,
  useDashboardCollection,
  useDashboardFieldOptions,
} from "saltbox-core/features/minions-dashboard";
import CollectionCreateModal from "saltbox-core/shared/components/collection-create-modal/collection-create-modal";
import { CollectionMinionsCountTag } from "saltbox-core/shared/components/collection-minions-count-tag";
import { MinionsQueryBuilder } from "saltbox-core/shared/components/minions-query-builder";
import { COLLECTION_TAB_QUERY_PARAM } from "saltbox-core/shared/constants/collection";
import { ExtraDataCategoriesContext } from "saltbox-core/shared/contexts/extra-data-categories-context";
import { localizeCollectionReferenceError } from "saltbox-core/shared/helpers/localize-collection-reference-error";
import { useMinionFilterSchemaLocalization } from "saltbox-core/shared/hooks/useMinionFilterSchemaLocalization";
import { asParcelConfig } from "saltbox-core/shared/utils/as-parcel-config";
import {
  appStore,
  CollectionStore,
  collectionsFlatListStore,
  collectionsTreeStore,
  ExtraDataCategoriesStore,
  i18nStore,
  MinionFilterStore,
  TasksFilterStore,
} from "saltbox-core/store";

import { CollectionInfoPopover } from "./-components/collection-info-popover";
import { MinionsDashboardView } from "./-components/minions-dashboard-view";
import { MinionsListView } from "./-components/minions-list-view";
import { MinionsTaskView } from "./-components/minions-task-view";
import styles from "./index.module.css";

type TabItems = ComponentProps<typeof Tabs>["items"];

const STORAGE_KEY_PREFIX = "minions";
const EXTRA_DATA_CATEGORIES_PAGE_SIZE = 200;

const createMinionFilterStore = () => {
  const store = new MinionFilterStore(`${STORAGE_KEY_PREFIX}ListFilter`);
  const saved = localStorage.getItem("minionsFilter");

  if (saved) {
    localStorage.removeItem("minionsFilter");
    try {
      store.currentFilters = generateIdsForQuery(JSON.parse(saved));
      store.handleSearch();
    } catch {
      // ignore invalid filter payload
    }
  }

  return store;
};

const MinionsPage = observer(() => {
  const { t } = useTranslation();

  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [collectionStore] = useState(new CollectionStore());
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAddDashboardBlockModalOpen, setIsAddDashboardBlockModalOpen] = useState(false);
  const [editingDashboardCardId, setEditingDashboardCardId] = useState<string | null>(null);

  const minionFilterStore = useMemo(() => createMinionFilterStore(), []);
  const [extraDataCategoriesStore] = useState(
    () => new ExtraDataCategoriesStore({ pageSize: EXTRA_DATA_CATEGORIES_PAGE_SIZE })
  );
  useMinionFilterSchemaLocalization(minionFilterStore);
  const tasksFilterStore = useMemo(
    () => new TasksFilterStore([], `${STORAGE_KEY_PREFIX}TasksFilter`),
    []
  );
  const policiesFilterStore = useMemo(
    () => new TasksFilterStore([], `${STORAGE_KEY_PREFIX}PoliciesFilter`),
    []
  );

  const {
    isOpen: shownMinionsFilters,
    toggle: toggleShownMinionsFilters,
    open: openMinionsFilters,
    close: closeMinionsFilters,
  } = useFiltersToggle(false);
  const deferredShownMinionsFilters = useDeferredValue(shownMinionsFilters);
  const showMinionsFilters = shownMinionsFilters && deferredShownMinionsFilters;

  const tabKey = useMemo(
    () => searchParams.get(COLLECTION_TAB_QUERY_PARAM) || "list",
    [searchParams]
  );

  useLayoutEffect(() => {
    if (location.state?.resetFilters) {
      minionFilterStore.handleResetFiltersSilent();
      closeMinionsFilters();
    }
  }, [location.pathname, location.search, location.state, minionFilterStore, closeMinionsFilters]);

  useLayoutEffect(() => {
    minionFilterStore.loadFiltersScheme();
    extraDataCategoriesStore.loadCategories();
  }, [minionFilterStore, extraDataCategoriesStore]);

  useEffect(() => {
    return () => {
      extraDataCategoriesStore.reset();
      extraDataCategoriesStore.categoriesLoad.resetInitial();
    };
  }, [extraDataCategoriesStore]);

  const { options: dashboardFieldOptions, isLoading: isDashboardFieldsLoading } =
    useDashboardFieldOptions(minionFilterStore.filterSchema, extraDataCategoriesStore);

  const editingCard = useMemo(
    () => dashboardStore.cards.find((c) => c.id === editingDashboardCardId) ?? null,
    [editingDashboardCardId]
  );

  const fieldOptionsForModal = useMemo(() => {
    if (!editingCard || editingCard.kind === "collection-history") {
      return dashboardFieldOptions;
    }
    if (dashboardFieldOptions.some((o) => o.source === editingCard.fieldSource)) {
      return dashboardFieldOptions;
    }
    return [toDashboardFieldOption(editingCard), ...dashboardFieldOptions];
  }, [dashboardFieldOptions, editingCard]);

  const addDashboardCard = () => {
    setEditingDashboardCardId(null);
    setIsAddDashboardBlockModalOpen(true);
  };

  const editDashboardCard = (cardId: string) => {
    setEditingDashboardCardId(cardId);
    setIsAddDashboardBlockModalOpen(true);
  };

  const handleEditCollection = () => {
    navigate(`/core/collections?slug=${encodeURIComponent(slug ?? "")}`);
  };

  const handleSaveAsNew = () => {
    setIsCreateModalOpen(true);
  };

  // const handleDeleteCollection = () => {
  //   setIsDeleteModalOpen(true);
  // };

  const collectionMenuItems = [
    {
      key: "edit",
      label: t("minions.edit"),
      icon: <EditOutlined />,
      onClick: handleEditCollection,
      disabled: slug === "root",
      title: slug === "root" ? t("minions.root-collection-cannot-edit") : undefined,
    },
    {
      key: "save-as-new",
      label: t("minions.save-as-new"),
      icon: <SaveOutlined />,
      onClick: handleSaveAsNew,
      disabled: minionFilterStore.currentFilters.rules.length === 0,
      title:
        minionFilterStore.currentFilters.rules.length === 0
          ? t("minions.add-filters-to-save")
          : undefined,
    },
    // {
    //   key: "delete",
    //   label: t("minions.delete"),
    //   icon: <DeleteOutlined />,
    //   onClick: handleDeleteCollection,
    //   danger: true,
    //   disabled: slug === "root",
    //   title: slug === "root" ? t("minions.root-collection-cannot-delete") : undefined,
    // },
  ];

  useDashboardCollection(slug);

  useEffect(() => {
    if (slug) {
      collectionStore.setCollectionSlug(slug);
    }
  }, [slug]);

  useEffect(() => {
    if (location.state?.resetFilters) {
      navigate(location.pathname + location.search, {
        replace: true,
        state: {},
      });
    }
  }, [location, navigate]);

  useEffect(() => {
    if (minionFilterStore.activeFiltersCount > 0) {
      openMinionsFilters();
    }
  }, [minionFilterStore.activeFiltersCount, openMinionsFilters]);

  const goToClientList = useCallback(() => {
    setSearchParams((prev) => {
      const newParams = new URLSearchParams(prev);
      newParams.set(COLLECTION_TAB_QUERY_PARAM, "list");
      newParams.delete(EXTRA_DATA_CATEGORY_QUERY_PARAM);
      return newParams;
    });
  }, [setSearchParams]);

  const minionsTabs = useMemo<TabItems>(() => {
    const tabs: TabItems = [
      {
        label: t("minions.tab-list"),
        key: "list",
        children:
          tabKey === "list" ? (
            <MinionsListView
              slug={slug}
              filterStore={minionFilterStore}
              showFilter={showMinionsFilters}
              collectionStore={collectionStore}
              onAddFilter={openMinionsFilters}
            />
          ) : null,
        className: styles.flexTab,
      },
      {
        label: t("minions.tab-statistics"),
        key: "statistics",
        children:
          tabKey === "statistics" ? (
            <MinionsDashboardView
              slug={slug}
              filterStore={minionFilterStore}
              fieldOptions={dashboardFieldOptions}
              filterControls={
                showMinionsFilters && (
                  <MinionsQueryBuilder
                    slug={slug}
                    filterStore={minionFilterStore}
                    searchLoading={false}
                  />
                )
              }
              onEditCard={editDashboardCard}
              onAddCard={addDashboardCard}
            />
          ) : null,
      },
    ];

    tabs.push({
      label: t("minions.extra-data.tab"),
      key: "extra-data",
      children:
        tabKey === "extra-data" ? (
          <CollectionExtraDataTab
            collectionSlug={slug}
            filterStore={minionFilterStore}
            onFilterAdded={openMinionsFilters}
            filterControls={
              showMinionsFilters ? (
                <MinionsQueryBuilder
                  slug={slug}
                  filterStore={minionFilterStore}
                  onSearch={goToClientList}
                  searchLoading={false}
                />
              ) : null
            }
          />
        ) : null,
      className: styles.flexTab,
    });

    tabs.push(
      {
        label: t("minions.tab-tasks"),
        key: "tasks",
        children:
          tabKey === "tasks" ? (
            <MinionsTaskView
              slug={slug}
              taskType={TaskType.Classic}
              filterStore={tasksFilterStore}
            />
          ) : null,
        className: styles.flexTab,
      },
      {
        label: t("minions.tab-policies"),
        key: "policies",
        children:
          tabKey === "policies" ? (
            <MinionsTaskView
              slug={slug}
              taskType={TaskType.Policy}
              filterStore={policiesFilterStore}
            />
          ) : null,
        className: styles.flexTab,
      }
    );

    if (appStore.pluginsStore?.plugins?.["minions.tabs"]) {
      for (const pluginTab of appStore.pluginsStore.plugins["minions.tabs"]) {
        tabs.push({
          label: resolvePluginLocalizedLabel(
            pluginTab.label ?? pluginTab.key,
            i18nStore.currentLanguage,
            pluginTab.key
          ),
          key: pluginTab.key,
          children:
            tabKey === pluginTab.key ? (
              <Parcel
                config={asParcelConfig(pluginTab.parcel)}
                wrapWith={pluginTab.wrapWith}
                wrapStyle={{ ...(pluginTab.wrapStyle || {}) }}
                customProps={{
                  slug,
                }}
              />
            ) : null,
          style: pluginTab.tabStyle,
        });
      }
    }

    return tabs;
  }, [
    slug,
    collectionStore.collection?.id,
    showMinionsFilters,
    appStore.pluginsStore?.plugins?.["minions.tabs"],
    i18nStore.currentLanguage,
    tabKey,
    t,
    minionFilterStore,
    dashboardFieldOptions,
    tasksFilterStore,
    policiesFilterStore,
    openMinionsFilters,
    goToClientList,
    editDashboardCard,
    addDashboardCard,
  ]);

  return (
    <>
      <PageHeader
        title={`${t("minions.title")} ${collectionStore.collection?.title}`}
        titleExtra={
          collectionStore.collection ? (
            <CollectionMinionsCountTag count={collectionStore.collection.minions_count ?? 0} />
          ) : undefined
        }
      />

      <ErrorZone
        level="page"
        loaders={[collectionStore.collectionLoad]}
        onNavigateHome={() => navigate("/core/minions")}
      >
        {/* Схема фильтров не блокирует таблицу: ошибка показывается баннером сверху. */}
        <ErrorZone
          level="block"
          keepContentOnError
          loaders={[minionFilterStore.filterSchemaLoad, extraDataCategoriesStore.categoriesLoad]}
        >
          <ExtraDataCategoriesContext.Provider value={extraDataCategoriesStore}>
            <Tabs
              className={styles.minionsTabs}
              tabBarExtraContent={{
                right: (
                  <>
                    <Flex gap={8}>
                      {["list", "statistics", "extra-data"].includes(tabKey) && (
                        <>
                          <CollectionInfoPopover
                            slug={slug}
                            collectionStore={collectionStore}
                            filterSchema={minionFilterStore.filterSchema}
                          />

                          <FilterToggleButton
                            label={t("minions.client-filters-button")}
                            isOpen={shownMinionsFilters}
                            activeFiltersCount={minionFilterStore.activeFiltersCount}
                            onToggle={toggleShownMinionsFilters}
                          />

                          <SettingsDropdown menu={{ items: collectionMenuItems }} />
                        </>
                      )}
                    </Flex>
                  </>
                ),
              }}
              items={minionsTabs}
              onChange={(newTabKey) => {
                setSearchParams((prev) => {
                  const newParams = new URLSearchParams(prev);
                  newParams.set(COLLECTION_TAB_QUERY_PARAM, newTabKey);
                  if (newTabKey !== "extra-data") {
                    newParams.delete(EXTRA_DATA_CATEGORY_QUERY_PARAM);
                  }
                  return newParams;
                });
              }}
              activeKey={tabKey}
              destroyOnHidden={true}
            />
          </ExtraDataCategoriesContext.Provider>
        </ErrorZone>
      </ErrorZone>

      <Modal
        title={t("collection.delete-collection")}
        open={isDeleteModalOpen}
        onOk={async () => {
          const parentSlug = collectionStore.collection.parent_slug;
          const deletedSlug = collectionStore.collection.slug;

          const result = await runMutation({
            run: () => collectionStore.deleteCollection(),
            onError: (error) =>
              notifyAppError(
                localizeCollectionReferenceError(error, t, collectionsFlatListStore.items),
                t("collection.error-deleting-collection")
              ),
          });

          setIsDeleteModalOpen(false);
          if (!result.ok) return;

          collectionsTreeStore.removeNode(deletedSlug);
          notify.success(t("collection.collection-deleted-successfully"));
          minionFilterStore.handleResetFilters();
          navigate(`/core/minions/${parentSlug}`);
        }}
        onCancel={() => setIsDeleteModalOpen(false)}
        okText={t("common.delete")}
        cancelText={t("common.cancel")}
        okButtonProps={{ danger: true }}
      >
        <p>
          {t("collection.are-you-sure-you-want-to-delete-collection", {
            name: collectionStore.collection?.title,
          })}
        </p>
      </Modal>

      <CollectionCreateModal
        query={minionFilterStore.searchMongoDBQuery}
        parentSlug={slug || ""}
        isOpen={isCreateModalOpen}
        onBeforeNavigate={() => {
          closeMinionsFilters();
        }}
        onClose={() => {
          setIsCreateModalOpen(false);
        }}
      />

      <MinionsDashboardAddBlockModal
        open={isAddDashboardBlockModalOpen}
        initialCard={
          dashboardStore.cards.find((card) => card.id === editingDashboardCardId) ?? null
        }
        fieldOptions={fieldOptionsForModal}
        isLoading={isDashboardFieldsLoading}
        onClose={() => {
          setIsAddDashboardBlockModalOpen(false);
          setEditingDashboardCardId(null);
        }}
        onSubmit={(input) => {
          if (editingDashboardCardId) {
            dashboardStore.updateCard(editingDashboardCardId, input);
          } else {
            dashboardStore.addCard(input);
          }
          setIsAddDashboardBlockModalOpen(false);
        }}
      />
    </>
  );
});

export default MinionsPage;
