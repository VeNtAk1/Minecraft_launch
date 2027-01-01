export type InstanceInfo = {
  id: string;
  name: string;
  root_path: string;
  minecraft_dir: string;
  mods_dir: string;
  minecraft_version: string | null;
  loader_version: string | null;
  mods_count: number;
};

export type ModInfo = {
  file_name: string;
  name: string;
  mod_id: string | null;
  version: string | null;
  description: string | null;
  size_bytes: number;
  enabled: boolean;
};