
use serde::Serialize;
use std::{
    env,
    fs::{self, File},
    io::Read,
    path::{Path, PathBuf},
    process::Command
};
use zip::ZipArchive;

#[derive(Debug, Clone, Serialize)]
pub struct InstanceInfo {
    pub id: String,
    pub name: String,
    pub root_path: String,
    pub minecraft_dir: String,
    pub mods_dir: String,
    pub minecraft_version: Option<String>,
    pub loader_version: Option<String>,
    pub mods_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ModInfo {
    pub file_name: String,
    pub name: String,
    pub mod_id: Option<String>,
    pub version: Option<String>,
    pub description: Option<String>,
    pub size_bytes: u64,
    pub enabled: bool,
}

fn appdata_dir() -> Result<PathBuf, String> {
    env::var_os("APPDATA")
        .map(PathBuf::from)
        .ok_or_else(|| "Переменная APPDATA не найдена.".to_string())
}

fn launcher_roots() -> Result<Vec<PathBuf>, String> {
    let mut candidates = Vec::new();

    // Основной путь Windows.
    if let Some(appdata) = env::var_os("APPDATA") {
        let appdata = PathBuf::from(appdata);

        candidates.push(appdata.join("ElyPrismLauncher"));
        candidates.push(appdata.join("PineconeMC"));
        candidates.push(appdata.join("pineconemc"));
        candidates.push(appdata.join("PineconeMC").join("data"));
    }

    // Резервный поиск через профиль Windows.
    if let Some(profile) = env::var_os("USERPROFILE") {
        let roaming = PathBuf::from(&profile)
            .join("AppData")
            .join("Roaming");

        candidates.push(roaming.join("ElyPrismLauncher"));
        candidates.push(roaming.join("PineconeMC"));
        candidates.push(roaming.join("pineconemc"));
    }

    // Portable-версия рядом с приложением.
    if let Ok(exe) = env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join("ElyPrismLauncher"));
            candidates.push(parent.join("PineconeMC"));
            candidates.push(parent.to_path_buf());
        }
    }

    candidates.retain(|p| p.join("instances").is_dir());
    candidates.sort();
    candidates.dedup();

    if candidates.is_empty() {
        return Err(
            "Не найден каталог экземпляров ElyPrismLauncher. \
            Проверены APPDATA, USERPROFILE и папка приложения."
                .to_string()
        );
    }

    Ok(candidates)
}
fn parse_cfg_name(cfg: &Path, fallback: &str) -> String {
    fs::read_to_string(cfg)
        .ok()
        .and_then(|contents| {
            contents.lines().find_map(|line| {
                line.trim()
                    .strip_prefix("name=")
                    .map(|s| s.trim().to_string())
            })
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback.to_string())
}

fn read_components(root: &Path) -> (Option<String>, Option<String>) {
    let path = root.join("mmc-pack.json");

    let Ok(data) = fs::read_to_string(path) else {
        return (None, None);
    };

    let Ok(json) = serde_json::from_str::<serde_json::Value>(&data) else {
        return (None, None);
    };

    let mut mc = None;
    let mut fabric = None;

    if let Some(components) = json.get("components").and_then(|v| v.as_array()) {
        for component in components {
            let uid = component
                .get("uid")
                .and_then(|v| v.as_str())
                .unwrap_or("");

            let version = component
                .get("version")
                .and_then(|v| v.as_str())
                .map(str::to_string);

            if uid == "net.minecraft" {
                mc = version.clone();
            }

            if uid == "net.fabricmc.fabric-loader" {
                fabric = version;
            }
        }
    }

    (mc, fabric)
}

// ElyPrismLauncher / Prism Launcher uses "minecraft".
// Other launchers may use ".minecraft" or the instance root.
fn minecraft_dir(root: &Path) -> PathBuf {
    let candidates = [
        root.join("minecraft"),
        root.join(".minecraft"),
    ];

    for candidate in candidates {
        if candidate.is_dir() {
            return candidate;
        }
    }

    root.to_path_buf()
}

fn count_mods(dir: &Path) -> usize {
    fs::read_dir(dir)
        .map(|items| {
            items
                .flatten()
                .filter(|item| {
                    item.path()
                        .extension()
                        .is_some_and(|ext| ext.eq_ignore_ascii_case("jar"))
                })
                .count()
        })
        .unwrap_or(0)
}

pub fn discover_instances() -> Result<Vec<InstanceInfo>, String> {
    let roots = launcher_roots()?;
    let mut result = Vec::new();

    for launcher_root in roots {
        let instances_dir = launcher_root.join("instances");

        let entries = match fs::read_dir(&instances_dir) {
            Ok(entries) => entries,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let root = entry.path();

            if !root.is_dir() {
                continue;
            }

            let id = entry.file_name().to_string_lossy().to_string();

            // Ignore directories that are not actual instances.
            if !root.join("instance.cfg").is_file() {
                continue;
            }

            let name = parse_cfg_name(&root.join("instance.cfg"), &id);
            let mc_dir = minecraft_dir(&root);
            let mods_dir = mc_dir.join("mods");

            let mods_count = count_mods(&mods_dir);

            let (minecraft_version, loader_version) =
                read_components(&root);

            result.push(InstanceInfo {
                id: format!(
                    "{}::{}",
                    launcher_root.to_string_lossy(),
                    id
                ),
                name,
                root_path: root.to_string_lossy().to_string(),
                minecraft_dir: mc_dir.to_string_lossy().to_string(),
                mods_dir: mods_dir.to_string_lossy().to_string(),
                minecraft_version,
                loader_version,
                mods_count,
            });
        }
    }

    result.sort_by(|a, b| {
        a.name.to_lowercase().cmp(&b.name.to_lowercase())
    });

    Ok(result)
}

fn resolve_instance(instance_id: &str) -> Result<PathBuf, String> {
    let mut parts = instance_id.splitn(2, "::");

    let root = parts
        .next()
        .ok_or("Некорректный ID экземпляра")?;

    let id = parts
        .next()
        .ok_or("Некорректный ID экземпляра")?;

    let path = PathBuf::from(root)
        .join("instances")
        .join(id);

    if !path.is_dir() {
        return Err("Экземпляр больше не существует.".to_string());
    }

    Ok(path)
}

pub fn mods_path(instance_id: &str) -> Result<PathBuf, String> {
    Ok(minecraft_dir(&resolve_instance(instance_id)?).join("mods"))
}

pub fn list_mods(instance_id: &str) -> Result<Vec<ModInfo>, String> {
    let dir = mods_path(instance_id)?;
    let disabled_dir = dir.join("disabled");

    let mut mods = Vec::new();

    if dir.exists() {
        read_mods_from_dir(&dir, true, &mut mods)?;
    }

    if disabled_dir.exists() {
        read_mods_from_dir(&disabled_dir, false, &mut mods)?;
    }

    mods.sort_by(|a, b| {
        a.name.to_lowercase().cmp(&b.name.to_lowercase())
    });

    Ok(mods)
}



pub fn set_mod_enabled(
    instance_id: &str,
    file_name: &str,
    enabled: bool,
) -> Result<(), String> {
    if file_name.is_empty()
        || file_name == "."
        || file_name == ".."
        || file_name.contains('/')
        || file_name.contains('\\')
    {
        return Err("Некорректное имя файла мода.".to_string());
    }

    let file_path = Path::new(file_name);

    if !file_path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("jar"))
    {
        return Err("Разрешено переключать только JAR-файлы.".to_string());
    }

    let mods_dir = mods_path(instance_id)?;
    let disabled_dir = mods_dir.join("disabled");

    let (source, destination) = if enabled {
        (
            disabled_dir.join(file_name),
            mods_dir.join(file_name),
        )
    } else {
        (
            mods_dir.join(file_name),
            disabled_dir.join(file_name),
        )
    };

    if !source.is_file() {
        return Err(format!(
            "Файл мода не найден: {}",
            source.display()
        ));
    }

    if destination.exists() {
        return Err(format!(
            "Файл с таким именем уже существует: {}",
            destination.display()
        ));
    }

    if !enabled {
        fs::create_dir_all(&disabled_dir)
            .map_err(|e| format!("Не удалось создать папку disabled: {e}"))?;
    }

    fs::rename(&source, &destination)
        .map_err(|e| format!("Не удалось переместить мод: {e}"))?;

    Ok(())
}


fn read_mods_from_dir(
    dir: &Path,
    enabled: bool,
    mods: &mut Vec<ModInfo>,
) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;

    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();

        if !path.is_file()
            || !path
                .extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("jar"))
        {
            continue;
        }

        let file_name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();

        let size_bytes = entry
            .metadata()
            .map(|m| m.len())
            .unwrap_or(0);

        let (name, mod_id, version, description) =
            read_fabric_metadata(&path)
                .unwrap_or_else(|| {
                    (file_name.clone(), None, None, None)
                });

        mods.push(ModInfo {
            file_name,
            name,
            mod_id,
            version,
            description,
            size_bytes,
            enabled,
        });
    }

    Ok(())
}

fn read_fabric_metadata(
    path: &Path,
) -> Option<(
    String,
    Option<String>,
    Option<String>,
    Option<String>,
)> {
    let file = File::open(path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;

    let mut metadata = archive
        .by_name("fabric.mod.json")
        .ok()?;

    let mut contents = String::new();

    metadata.read_to_string(&mut contents).ok()?;

    let json: serde_json::Value =
        serde_json::from_str(&contents).ok()?;

    let id = json
        .get("id")
        .and_then(|v| v.as_str())
        .map(str::to_string);

    let version = json
        .get("version")
        .and_then(|v| v.as_str())
        .map(str::to_string);

    let name = json
        .get("name")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .or_else(|| id.clone())
        .unwrap_or_else(|| {
            path.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string()
        });

    let description = json
        .get("description")
        .and_then(|v| v.as_str())
        .map(str::to_string);
        

    Some((name, id, version, description))
}

fn find_launcher_exe() -> Result<PathBuf, String> {
    let mut candidates = Vec::new();

    if let Some(local_app_data) = env::var_os("LOCALAPPDATA") {
        candidates.push(
            PathBuf::from(local_app_data)
                .join("Programs")
                .join("ElyPrismLauncher")
                .join("elyprismlauncher.exe")
        );
    }

    if let Some(profile) = env::var_os("USERPROFILE") {
        candidates.push(
            PathBuf::from(profile)
                .join("AppData")
                .join("Local")
                .join("Programs")
                .join("ElyPrismLauncher")
                .join("elyprismlauncher.exe")
        );
    }

    for path in &candidates {
        if path.is_file() {
            return Ok(path.clone());
        }
    }

    Err(format!(
        "Не найден elyprismlauncher.exe. Проверенные пути: {}",
        candidates
            .iter()
            .map(|p| p.display().to_string())
            .collect::<Vec<_>>()
            .join("; ")
    ))
}



pub fn launch_instance(instance_id: &str) -> Result<(), String> {
    let instance_root = resolve_instance(instance_id)?;

    let id = instance_root
        .file_name()
        .ok_or("Не удалось определить ID экземпляра")?
        .to_string_lossy()
        .to_string();

    let launcher_root = instance_root
        .parent()
        .and_then(Path::parent)
        .ok_or("Не удалось определить папку PineconeMC")?;

    let launcher_exe = find_launcher_exe()?;

    Command::new(&launcher_exe)
        .current_dir(&launcher_root)
        .arg("--dir")
        .arg(&launcher_root)
        .arg("--launch")
        .arg(&id)
        .arg("--profile")
        .arg("VeNtAki")
        .spawn()
        .map_err(|e| {
            format!("Не удалось запустить PineconeMC: {e}")
        })?;

    Ok(())
}