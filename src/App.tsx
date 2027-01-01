
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { InstanceInfo, ModInfo } from "./types";

type Page = "home" | "mods" | "versions" | "settings";

type Toast = {
  id: number;
  message: string;
  type: "success" | "error";
};

const nav: { id: Page; label: string; icon: string }[] = [
  { id: "home", label: "Главная", icon: "⌂" },
  { id: "mods", label: "Моды", icon: "▦" },
  { id: "versions", label: "Версии", icon: "◷" },
  { id: "settings", label: "Настройки", icon: "⚙" },
];

function App() {
  const [page, setPage] = useState<Page>("home");
  const [instances, setInstances] = useState<InstanceInfo[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [mods, setMods] = useState<ModInfo[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [togglingMod, setTogglingMod] = useState("");
  const [refreshAnimation, setRefreshAnimation] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const selected = instances.find((x) => x.id === selectedId) ?? null;

  function showToast(
    message: string,
    type: "success" | "error" = "success",
  ) {
    setToast({
      id: Date.now() + Math.random(),
      message,
      type,
    });
  }

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast((current) =>
        current?.id === toast.id ? null : current,
      );
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [toast]);

  async function refreshInstances() {
    setLoading(true);

    try {
      const found = await invoke<InstanceInfo[]>("list_instances");
      setInstances(found);

      const nextSelectedId = found.some((x) => x.id === selectedId)
        ? selectedId
        : (found[0]?.id ?? "");

      setSelectedId(nextSelectedId);

      if (nextSelectedId) {
        const updatedMods = await invoke<ModInfo[]>("list_mods", {
          instanceId: nextSelectedId,
        });
        setMods(updatedMods);
      } else {
        setMods([]);
      }

      if (!found.length) {
        showToast(
          "PineconeMC не найден или в нём пока нет игровых экземпляров.",
          "error",
        );
      }
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      setLoading(false);
    }
  }

  async function refreshMods(instanceId = selectedId) {
    if (!instanceId) {
      setMods([]);
      return;
    }

    try {
      const found = await invoke<ModInfo[]>("list_mods", { instanceId });
      setMods(found);
    } catch (e) {
      showToast(String(e), "error");
      setMods([]);
    }
  }

  async function toggleMod(mod: ModInfo) {
    if (togglingMod) return;

    const newEnabled = !mod.enabled;

    setTogglingMod(mod.file_name);

    try {
      await invoke("set_mod_enabled", {
        instanceId: selectedId,
        fileName: mod.file_name,
        enabled: newEnabled,
      });

      setMods((currentMods) =>
        currentMods.map((item) =>
          item.file_name === mod.file_name
            ? { ...item, enabled: newEnabled }
            : item,
        ),
      );

      showToast(
        newEnabled
          ? `Мод ${mod.name} включён.`
          : `Мод ${mod.name} отключён.`,
      );
    } catch (e) {
      showToast(
        `Не удалось переключить мод: ${String(e)}`,
        "error",
      );
    } finally {
      setTogglingMod("");
    }
  }

  useEffect(() => {
    void refreshInstances();
  }, []);

  useEffect(() => {
    void refreshMods();
  }, [selectedId]);

  const filteredMods = useMemo(() => {
    const q = query.trim().toLowerCase();

    if (!q) return mods;

    return mods.filter((m) =>
      [m.name, m.mod_id, m.version, m.file_name].some((v) =>
        v?.toLowerCase().includes(q),
      ),
    );
  }, [mods, query]);

  async function openMods() {
    if (!selected) return;

    try {
      await invoke("open_mods_folder", {
        instanceId: selected.id,
      });

      showToast("Папка модов открыта в Проводнике.");
    } catch (e) {
      showToast(String(e), "error");
    }
  }

  async function launchGame() {
    if (!selected || launching) return;

    setLaunching(true);

    try {
      await invoke("launch_instance", {
        instanceId: selected.id,
      });

      showToast(
        `Запрос на запуск Minecraft ${selected.minecraft_version ?? ""} передан PineconeMC.`,
      );
    } catch (e) {
      showToast(
        `Не удалось запустить Minecraft: ${String(e)}`,
        "error",
      );
    } finally {
      setLaunching(false);
    }
  }

  async function handleRefresh() {
    if (loading) return;

    setRefreshAnimation(true);

    await new Promise((resolve) => setTimeout(resolve, 150));

    try {
      await refreshInstances();
    } finally {
      setTimeout(() => {
        setRefreshAnimation(false);
      }, 350);
    }
  }

  const pageTitle = nav.find((x) => x.id === page)?.label ?? "Главная";

  return (
    <div className="app-shell">
      <div className="toast-container" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            className={`toast toast-${toast.type}`}
            role="status"
          >
            <span className="toast-icon">
              {toast.type === "success" ? "✓" : "!"}
            </span>

            <span className="toast-message">{toast.message}</span>

            <button
              className="toast-close"
              onClick={() => setToast(null)}
              aria-label="Закрыть уведомление"
            >
              ×
            </button>
          </div>
        )}
      </div>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">M</div>
          <div>
            <strong>MCC</strong>
            <span>CONTROL CENTER</span>
          </div>
        </div>

        <div className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>

        <nav>
          {nav.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? "active" : ""}`}
              onClick={() => setPage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.id === "mods" && (
                <span className="nav-count">{mods.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-dot" />
          <b>
            {instances.length
              ? "PineconeMC обнаружен"
              : "Ожидание обнаружения"}
          </b>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumbs">
            MCC <span>/</span> {pageTitle}
          </div>

          <div className="top-actions">
            <div className="avatar">MC</div>
          </div>
        </header>

        <div className={`content ${refreshAnimation ? "refreshing" : ""}`}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                MINECRAFT CONTROL CENTER / 0.1.0
              </div>
              <h1>{pageTitle}</h1>
              <p>
                {page === "mods"
                  ? "Управление модами выбранного экземпляра PineconeMC."
                  : "Единый центр управления игровыми экземплярами и настройками."}
              </p>
            </div>

            <button
              className="button secondary refresh-button"
              onClick={() => void handleRefresh()}
              disabled={loading}
            >
              <span
                className={`refresh-icon ${
                  loading || refreshAnimation ? "spinning" : ""
                }`}
              >
                ↻
              </span>
              {loading ? "Обновление..." : "Обновить данные"}
            </button>
          </div>

          <section className="instance-bar">
            <div className="instance-label">
              <span className="mini-label">АКТИВНЫЙ ЭКЗЕМПЛЯР</span>
              <strong>{selected?.name ?? "Экземпляр не выбран"}</strong>
              <small>
                {selected
                  ? selected.root_path
                  : "Проверьте расположение PineconeMC"}
              </small>
            </div>

            <div className="instance-controls">
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                disabled={!instances.length || launching}
              >
                {instances.length === 0 && (
                  <option value="">Нет экземпляров</option>
                )}

                {instances.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>

              <button
                className="button primary"
                onClick={() => void launchGame()}
                disabled={!selected || launching}
              >
                {launching ? "Запуск..." : "▶ Запустить Minecraft"}
              </button>

              <button
                className="button secondary"
                onClick={() => void openMods()}
                disabled={!selected}
              >
                Открыть папку Mods ↗
              </button>
            </div>
          </section>

          {page === "home" && (
            <Home
              selected={selected}
              modsCount={mods.length}
              onMods={() => setPage("mods")}
              onLaunch={() => void launchGame()}
              launching={launching}
            />
          )}

          {page === "mods" && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Установленные моды</h2>
                  <p>
                    Данные считываются непосредственно из папки выбранного
                    экземпляра.
                  </p>
                </div>
                <span className="count-chip">{mods.length} файлов</span>
              </div>

              <div className="toolbar">
                <div className="search-box">
                  <span>⌕</span>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Поиск по названию, ID или версии..."
                  />
                </div>

                <button
                  className="button secondary"
                  onClick={() => void refreshMods()}
                >
                  ↻ Обновить список
                </button>
              </div>

              <div className="mod-list">
                {filteredMods.map((mod) => (
                  <div className="mod-row" key={mod.file_name}>
                    <div className="mod-icon">▦</div>

                    <div className="mod-main">
                      <strong>{mod.name}</strong>
                      <span>{mod.mod_id ?? mod.file_name}</span>
                    </div>

                    <div className="mod-version">
                      {mod.version ?? "Версия неизвестна"}
                    </div>

                    <div className="mod-size">
                      {formatBytes(mod.size_bytes)}
                    </div>

                    <button
                      className={`mod-toggle ${
                        mod.enabled ? "is-enabled" : "is-disabled"
                      }`}
                      onClick={() => void toggleMod(mod)}
                      disabled={!!togglingMod || launching}
                    >
                      {togglingMod === mod.file_name
                        ? "..."
                        : mod.enabled
                          ? "Включён"
                          : "Отключён"}
                    </button>
                  </div>
                ))}

                {!filteredMods.length && (
                  <div className="empty-state">
                    <div>▦</div>
                    <b>
                      {mods.length
                        ? "Ничего не найдено"
                        : "Папка модов пуста"}
                    </b>
                    <span>
                      {mods.length
                        ? "Измените поисковый запрос."
                        : "Поместите Fabric-моды в папку mods выбранного экземпляра."}
                    </span>
                  </div>
                )}
              </div>

              <div className="panel-foot">
                На этом этапе лаунчер отображает JAR-файлы. Включение/отключение
                и управление зависимостями добавим следующим этапом.
              </div>
            </section>
          )}

          {page === "versions" && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Игровые экземпляры</h2>
                  <p>Обнаруженные профили PineconeMC.</p>
                </div>
                <span className="count-chip">
                  {instances.length} экземпляров
                </span>
              </div>

              {instances.map((x) => (
                <div className="version-row" key={x.id}>
                  <div className="version-icon">◈</div>

                  <div className="mod-main">
                    <strong>{x.name}</strong>
                    <span>
                      Minecraft {x.minecraft_version ?? "не определена"} ·
                      Fabric {x.loader_version ?? "не определён"}
                    </span>
                  </div>

                  <button
                    className="button secondary"
                    onClick={() => {
                      setSelectedId(x.id);
                      setPage("mods");
                    }}
                  >
                    Открыть моды
                  </button>
                </div>
              ))}

              {!instances.length && (
                <div className="empty-state">
                  <b>Экземпляры не найдены</b>
                  <span>Проверьте папку установки PineconeMC.</span>
                </div>
              )}
            </section>
          )}

          {page === "settings" && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Интеграция</h2>
                  <p>Пути и состояние обнаружения.</p>
                </div>
              </div>

              <div className="setting-row">
                <div>
                  <b>Папка PineconeMC</b>
                  <span>{instances[0]?.root_path ?? "Не обнаружена"}</span>
                </div>
                <span className="setting-state">
                  {instances.length ? "ОБНАРУЖЕНА" : "НЕ НАЙДЕНА"}
                </span>
              </div>

              <div className="setting-row">
                <div>
                  <b>Способ обнаружения</b>
                  <span>Автоматический поиск в %APPDATA%</span>
                </div>
              </div>

              <div className="setting-row">
                <div>
                  <b>Аккаунт PineconeMC</b>
                  <span>VeNtAki</span>
                </div>
                <span className="setting-state">ВЫБРАН</span>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function Home({
  selected,
  modsCount,
  onMods,
  onLaunch,
  launching,
}: {
  selected: InstanceInfo | null;
  modsCount: number;
  onMods: () => void;
  onLaunch: () => void;
  launching: boolean;
}) {
  return (
    <>
      <div className="hero">
        <div className="hero-copy">
          <div className="hero-tag">
            <i /> LOCAL INSTANCE CONNECTED
          </div>

          <h2>
            Твоя игра.
            <br />
            <em>Твои правила.</em>
          </h2>

          <p>Управляй модами и игровыми профилями в одном месте.</p>

          <button
            className="button primary"
            onClick={onLaunch}
            disabled={!selected || launching}
          >
            {launching ? "Запуск..." : "▶ Играть"}
          </button>

          <button className="button secondary" onClick={onMods}>
            Перейти к модам <span>→</span>
          </button>
        </div>

        <div className="hero-art">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="cube">M</div>

          <div className="float-card">
            <span>MODS</span>
            <b>{modsCount.toString().padStart(2, "0")}</b>
            <small>detected</small>
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <Stat
          label="ЭКЗЕМПЛЯРЫ"
          value={selected ? "01" : "00"}
          note={selected ? "Выбран профиль" : "Нет профилей"}
          icon="◈"
        />

        <Stat
          label="УСТАНОВЛЕННЫЕ МОДЫ"
          value={String(modsCount).padStart(2, "0")}
          note="JAR-файлы в папке mods"
          icon="▦"
        />

        <Stat
          label="ЗАГРУЗЧИК"
          value={selected?.loader_version ? "FABRIC" : "—"}
          note={selected?.loader_version ?? "Не определён"}
          icon="⌁"
        />
      </div>

      <div className="bottom-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Выбранный экземпляр</h2>
              <p>Текущий игровой профиль</p>
            </div>
            <span className="live-tag">● ACTIVE</span>
          </div>

          <div className="profile-info">
            <div className="profile-icon">M</div>
            <div>
              <b>{selected?.name ?? "PineconeMC не обнаружен"}</b>
              <span>
                {selected
                  ? `Minecraft ${selected.minecraft_version ?? "?"} · Fabric ${selected.loader_version ?? "?"}`
                  : "Ожидается обнаружение экземпляра"}
              </span>
            </div>
          </div>
        </div>

        <div className="panel quick-panel">
          <div className="panel-head">
            <div>
              <h2>Быстрые действия</h2>
              <p>Управление экземпляром</p>
            </div>
          </div>

          <button onClick={onMods}>
            ▦ <span>Открыть менеджер модов</span>
            <b>→</b>
          </button>
        </div>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <i>{icon}</i>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default App;
