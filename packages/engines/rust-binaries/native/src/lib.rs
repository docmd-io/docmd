/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

use napi_derive::napi;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use tokio::process::Command;

type TaskResult = Result<Value, String>;

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

#[napi]
pub async fn run_task(task_type: String, payload_json: String) -> napi::Result<String> {
  let payload: Value = serde_json::from_str(&payload_json)
    .map_err(|e| napi::Error::from_reason(format!("Invalid payload JSON: {e}")))?;

  let result: TaskResult = dispatch(&task_type, payload).await;

  match result {
    Ok(data) => serde_json::to_string(&data)
      .map_err(|e| napi::Error::from_reason(format!("Failed to serialise: {e}"))),
    Err(msg) => Ok(format!(r#"{{"error":"{}"}}"#, msg.replace('"', "\\\""))),
  }
}

async fn dispatch(task_type: &str, payload: Value) -> TaskResult {
  match task_type {
    "file:discover"     => file_discover(payload).await,
    "file:read"         => file_read(payload).await,
    "file:readBatch"    => file_read_batch(payload).await,
    "file:write"        => file_write(payload).await,
    "file:exists"       => file_exists(payload).await,
    "git:log"           => git_log(payload).await,
    "git:status"        => git_status(payload).await,
    "search:index"      => search_index(payload).await,
    "search:chunk"      => search_chunk(payload).await,
    "search:chunkBatch" => search_chunk_batch(payload).await,
    "search:quantize"   => search_quantize(payload).await,
    "search:cosine"     => search_cosine(payload).await,
    other               => Err(format!("Unknown task type: '{other}'")),
  }
}

// ---------------------------------------------------------------------------
// file:discover
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct FileEntry { path: String, size: u64, #[serde(rename = "mtimeMs")] mtime_ms: u64 }

const SKIP_DIRS: &[&str] = &["node_modules", ".git", ".docmd", "dist", "site"];

async fn file_discover(payload: Value) -> TaskResult {
  let dir = payload["dir"].as_str().ok_or_else(|| "file:discover: missing 'dir'".to_string())?;
  let extensions: Option<Vec<String>> = payload["extensions"].as_array()
    .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect());
  let exclude: Vec<String> = payload["exclude"].as_array()
    .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
    .unwrap_or_default();

  let mut results: Vec<FileEntry> = Vec::new();
  walk_dir(Path::new(dir), &extensions, &exclude, &mut results).map_err(|e| format!("file:discover: {e}"))?;
  serde_json::to_value(results).map_err(|e| e.to_string())
}

fn walk_dir(dir: &Path, extensions: &Option<Vec<String>>, extra_skip: &[String], results: &mut Vec<FileEntry>) -> std::io::Result<()> {
  let entries = match std::fs::read_dir(dir) { Ok(e) => e, Err(_) => return Ok(()) };
  for entry in entries.flatten() {
    let path = entry.path();
    let name_str = entry.file_name().to_string_lossy().to_string();
    if path.is_dir() {
      if !SKIP_DIRS.contains(&name_str.as_str()) && !extra_skip.iter().any(|s| s == &name_str) {
        walk_dir(&path, extensions, extra_skip, results)?;
      }
    } else if path.is_file() {
      let include = match extensions {
        None => true,
        Some(exts) => {
          let ext = path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
          exts.iter().any(|e| e == &ext || e == &name_str)
        }
      };
      if include {
        if let Ok(meta) = entry.metadata() {
          let mtime_ms = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
          results.push(FileEntry { path: path.to_string_lossy().into_owned(), size: meta.len(), mtime_ms });
        }
      }
    }
  }
  Ok(())
}

// ---------------------------------------------------------------------------
// file:read
// ---------------------------------------------------------------------------

async fn file_read(payload: Value) -> TaskResult {
  let file_path = payload["path"].as_str().ok_or_else(|| "file:read: missing 'path'".to_string())?;
  let content = tokio::fs::read_to_string(file_path).await.map_err(|e| format!("file:read: {e}"))?;
  Ok(Value::String(content))
}

// ---------------------------------------------------------------------------
// file:readBatch
// ---------------------------------------------------------------------------

async fn file_read_batch(payload: Value) -> TaskResult {
  let paths: Vec<String> = payload["paths"].as_array()
    .ok_or_else(|| "file:readBatch: missing 'paths'".to_string())?
    .iter().filter_map(|v| v.as_str().map(String::from)).collect();

  let mut handles = Vec::with_capacity(paths.len());
  for p in paths {
    handles.push(tokio::spawn(async move {
      let content = tokio::fs::read_to_string(&p).await.unwrap_or_default();
      (p, content)
    }));
  }

  let mut map = HashMap::new();
  for h in handles {
    let (p, c) = h.await.map_err(|e| format!("file:readBatch: {e}"))?;
    if !c.is_empty() { map.insert(p, c); }
  }
  serde_json::to_value(map).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// file:write
// ---------------------------------------------------------------------------

async fn file_write(payload: Value) -> TaskResult {
  let file_path = payload["path"].as_str().ok_or_else(|| "file:write: missing 'path'".to_string())?;
  let content = payload["content"].as_str().ok_or_else(|| "file:write: missing 'content'".to_string())?;
  if let Some(parent) = Path::new(file_path).parent() {
    tokio::fs::create_dir_all(parent).await.map_err(|e| format!("file:write mkdir: {e}"))?;
  }
  tokio::fs::write(file_path, content).await.map_err(|e| format!("file:write: {e}"))?;
  Ok(serde_json::json!({ "success": true }))
}

// ---------------------------------------------------------------------------
// file:exists
// ---------------------------------------------------------------------------

async fn file_exists(payload: Value) -> TaskResult {
  let file_path = payload["path"].as_str().ok_or_else(|| "file:exists: missing 'path'".to_string())?;
  Ok(Value::Bool(tokio::fs::metadata(file_path).await.is_ok()))
}

// ---------------------------------------------------------------------------
// git:log
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
struct GitEntry { hash: String, #[serde(rename = "shortHash")] short_hash: String, author: String, email: String, timestamp: u64, message: String }

fn normalize_git_rel(repo_root: &Path, fp: &str) -> Option<String> {
  let p = Path::new(fp);
  let abs = if p.is_absolute() {
    p.to_path_buf()
  } else {
    std::env::current_dir().ok()?.join(p)
  };
  let canon_file = std::fs::canonicalize(&abs).unwrap_or(abs);
  let rel = canon_file.strip_prefix(repo_root).ok()?;
  let s = rel.to_string_lossy().replace('\\', "/");
  if s.is_empty() { None } else { Some(s) }
}

async fn git_log(payload: Value) -> TaskResult {
  let file_paths: Vec<String> = payload["filePaths"].as_array()
    .ok_or_else(|| "git:log: missing 'filePaths'".to_string())?
    .iter().filter_map(|v| v.as_str().map(String::from)).collect();
  let max_commits = payload["maxCommits"].as_u64().unwrap_or(6) as usize;

  let mut map: HashMap<String, Vec<GitEntry>> = HashMap::with_capacity(file_paths.len());
  if file_paths.is_empty() {
    return serde_json::to_value(map).map_err(|e| e.to_string());
  }
  for fp in &file_paths {
    map.insert(fp.clone(), Vec::new());
  }

  // Probe git top-level ONCE (avoids spawning N failing git processes on non-git projects)
  let probe_dir = Path::new(&file_paths[0])
    .parent()
    .filter(|p| !p.as_os_str().is_empty() && p.exists())
    .map(|p| p.to_path_buf())
    .unwrap_or_else(|| std::env::current_dir().unwrap_or_else(|_| Path::new(".").to_path_buf()));

  let top_out = Command::new("git")
    .args(["rev-parse", "--show-toplevel"])
    .current_dir(&probe_dir)
    .output()
    .await;

  let repo_root_raw = match top_out {
    Ok(o) if o.status.success() => {
      let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
      if s.is_empty() { return serde_json::to_value(map).map_err(|e| e.to_string()); }
      s
    }
    _ => return serde_json::to_value(map).map_err(|e| e.to_string()),
  };

  let repo_root = std::fs::canonicalize(Path::new(&repo_root_raw))
    .unwrap_or_else(|_| Path::new(&repo_root_raw).to_path_buf());

  let mut rel_to_originals: HashMap<String, Vec<String>> = HashMap::new();
  for fp in &file_paths {
    if let Some(rel) = normalize_git_rel(&repo_root, fp) {
      rel_to_originals.entry(rel).or_default().push(fp.clone());
    }
  }
  if rel_to_originals.is_empty() {
    return serde_json::to_value(map).map_err(|e| e.to_string());
  }

  // Single-pass `git log --name-only` across all requested files
  let mut cmd = Command::new("git");
  cmd.current_dir(&repo_root);
  cmd.args([
    "-c", "core.quotepath=false",
    "log",
    "--format=DOCMD_GIT_COMMIT|%H|%h|%an|%ae|%at|%s",
    "--name-only",
  ]);
  if rel_to_originals.len() <= 200 {
    cmd.arg("--");
    for rel in rel_to_originals.keys() {
      cmd.arg(rel);
    }
  }

  let out = cmd.output().await;
  if let Ok(o) = out {
    if o.status.success() {
      let stdout = String::from_utf8_lossy(&o.stdout);
      let mut current_commit: Option<GitEntry> = None;
      let mut remaining = rel_to_originals.len();
      let mut satisfied: HashMap<String, bool> = HashMap::with_capacity(rel_to_originals.len());

      for line in stdout.lines() {
        if let Some(rest) = line.strip_prefix("DOCMD_GIT_COMMIT|") {
          if remaining == 0 {
            break;
          }
          let parts: Vec<&str> = rest.splitn(6, '|').collect();
          let ts = parts.get(4).and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
          current_commit = Some(GitEntry {
            hash: parts.first().unwrap_or(&"").to_string(),
            short_hash: parts.get(1).unwrap_or(&"").to_string(),
            author: parts.get(2).unwrap_or(&"").to_string(),
            email: parts.get(3).unwrap_or(&"").to_string(),
            timestamp: ts * 1000,
            message: parts.get(5).unwrap_or(&"").to_string(),
          });
        } else if !line.is_empty() {
          if let Some(ref commit) = current_commit {
            let trimmed = line.trim();
            if let Some(originals) = rel_to_originals.get(trimmed) {
              let mut all_full = true;
              for orig in originals {
                if let Some(entries) = map.get_mut(orig) {
                  if entries.len() < max_commits {
                    entries.push(commit.clone());
                  }
                  if entries.len() < max_commits {
                    all_full = false;
                  }
                }
              }
              if all_full && !satisfied.contains_key(trimmed) {
                satisfied.insert(trimmed.to_string(), true);
                remaining = remaining.saturating_sub(1);
              }
            }
          }
        }
      }
    }
  }

  serde_json::to_value(map).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// git:status
// ---------------------------------------------------------------------------

async fn git_status(_payload: Value) -> TaskResult {
  let out = Command::new("git").args(["status", "--porcelain"]).output().await.map_err(|e| format!("git:status: {e}"))?;
  let entries: Vec<Value> = String::from_utf8_lossy(&out.stdout).lines().filter(|l| !l.is_empty()).map(|line| {
    let status = if line.len() >= 2 { line[..2].trim() } else { "" };
    let path = if line.len() > 3 { &line[3..] } else { "" };
    serde_json::json!({ "status": status, "path": path })
  }).collect();
  Ok(Value::Array(entries))
}

// ---------------------------------------------------------------------------
// search:index
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct SearchDoc { id: String, title: String, content: String, path: String, locale: Option<String>, version: Option<String> }

#[derive(Serialize)]
struct IndexedDoc { id: String, title: String, content: String, path: String, #[serde(skip_serializing_if = "Option::is_none")] locale: Option<String>, #[serde(skip_serializing_if = "Option::is_none")] version: Option<String> }

async fn search_index(payload: Value) -> TaskResult {
  let docs: Vec<SearchDoc> = serde_json::from_value(payload["documents"].clone()).map_err(|e| format!("search:index: {e}"))?;
  let indexed: Vec<IndexedDoc> = docs.into_iter().map(|doc| IndexedDoc {
    id: doc.id, title: doc.title.to_lowercase(), content: doc.content.to_lowercase().chars().take(5000).collect(), path: doc.path, locale: doc.locale, version: doc.version,
  }).collect();
  let result = serde_json::json!({ "documents": indexed, "builtAt": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) });
  let s = serde_json::to_string(&result).map_err(|e| e.to_string())?;
  Ok(Value::String(s))
}

// ---------------------------------------------------------------------------
// search:chunk & search:chunkBatch
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct TextChunk {
  file: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  heading: Option<String>,
  text: String,
  range: [usize; 2],
}

fn parse_heading(line: &str) -> Option<String> {
  let bytes = line.as_bytes();
  let mut hashes = 0usize;
  while hashes < bytes.len() && hashes < 6 && bytes[hashes] == b'#' {
    hashes += 1;
  }
  if hashes >= 1 && hashes < bytes.len() && bytes[hashes].is_ascii_whitespace() {
    let trimmed = line[hashes..].trim();
    return Some(trimmed.to_string());
  }
  None
}

fn chunk_document(text: &str, file: &str, chunk_size: usize, chunk_overlap: usize) -> Vec<TextChunk> {
  let mut chunks: Vec<TextChunk> = Vec::new();
  let mut current_heading: Option<String> = None;
  let mut current_words: Vec<String> = Vec::new();
  let mut current_start: usize = 0;
  let mut byte_pos: usize = 0;

  for line in text.split('\n') {
    let line_bytes = line.len() + 1;

    if let Some(heading_text) = parse_heading(line) {
      if !current_words.is_empty() {
        chunks.push(TextChunk {
          file: file.to_string(),
          heading: current_heading.clone(),
          text: current_words.join(" "),
          range: [current_start, byte_pos],
        });
        if chunk_overlap > 0 && current_words.len() > chunk_overlap {
          let keep_from = current_words.len() - chunk_overlap;
          current_words = current_words[keep_from..].to_vec();
        } else if chunk_overlap == 0 {
          current_words.clear();
        }
        current_start = byte_pos;
      }
      current_heading = Some(heading_text);
    } else {
      for word in line.split_whitespace() {
        current_words.push(word.to_string());
      }
      if current_words.len() >= chunk_size {
        chunks.push(TextChunk {
          file: file.to_string(),
          heading: current_heading.clone(),
          text: current_words.join(" "),
          range: [current_start, byte_pos + line_bytes],
        });
        if chunk_overlap > 0 && current_words.len() > chunk_overlap {
          let keep_from = current_words.len() - chunk_overlap;
          current_words = current_words[keep_from..].to_vec();
        } else if chunk_overlap == 0 {
          current_words.clear();
        }
        current_start = byte_pos;
      }
    }

    byte_pos += line_bytes;
  }

  if !current_words.is_empty() {
    chunks.push(TextChunk {
      file: file.to_string(),
      heading: current_heading,
      text: current_words.join(" "),
      range: [current_start, byte_pos],
    });
  }

  chunks
}

async fn search_chunk(payload: Value) -> TaskResult {
  let text = payload["text"].as_str().unwrap_or("");
  let file = payload["file"].as_str().unwrap_or("");
  let chunk_size = payload["chunkSize"].as_u64().unwrap_or(256).max(1) as usize;
  let chunk_overlap = payload["chunkOverlap"].as_u64().unwrap_or(32) as usize;

  let chunks = chunk_document(text, file, chunk_size, chunk_overlap);
  serde_json::to_value(chunks).map_err(|e| e.to_string())
}

#[derive(Deserialize)]
struct BatchChunkDoc {
  text: String,
  file: String,
}

async fn search_chunk_batch(payload: Value) -> TaskResult {
  let docs: Vec<BatchChunkDoc> = serde_json::from_value(payload["documents"].clone())
    .map_err(|e| format!("search:chunkBatch: {e}"))?;
  let chunk_size = payload["chunkSize"].as_u64().unwrap_or(256).max(1) as usize;
  let chunk_overlap = payload["chunkOverlap"].as_u64().unwrap_or(32) as usize;

  let mut all_chunks: Vec<TextChunk> = Vec::new();
  for doc in &docs {
    all_chunks.extend(chunk_document(&doc.text, &doc.file, chunk_size, chunk_overlap));
  }
  serde_json::to_value(all_chunks).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// search:quantize
// ---------------------------------------------------------------------------

async fn search_quantize(payload: Value) -> TaskResult {
  let vectors: Vec<Vec<f64>> = serde_json::from_value(payload["vectors"].clone())
    .map_err(|e| format!("search:quantize: {e}"))?;
  let dimensions = payload["dimensions"].as_u64().unwrap_or(384) as usize;

  let mut quantized: Vec<Vec<i32>> = Vec::with_capacity(vectors.len());
  let mut mins: Vec<f64> = Vec::with_capacity(vectors.len());
  let mut ranges: Vec<f64> = Vec::with_capacity(vectors.len());

  for vec in vectors {
    let mut v = Vec::with_capacity(dimensions);
    for i in 0..dimensions {
      v.push(*vec.get(i).unwrap_or(&0.0));
    }

    let mut v_min = f64::INFINITY;
    let mut v_max = f64::NEG_INFINITY;
    for &x in &v {
      if x < v_min { v_min = x; }
      if x > v_max { v_max = x; }
    }
    if !v_min.is_finite() { v_min = 0.0; }
    if !v_max.is_finite() { v_max = 1.0; }

    let mut v_range = v_max - v_min;
    if v_range.abs() < 1e-10 {
      v_range = 1.0;
    }

    let q: Vec<i32> = v.iter().map(|&x| (((x - v_min) / v_range) * 255.0 - 128.0).round() as i32).collect();
    quantized.push(q);
    mins.push(v_min);
    ranges.push(v_range);
  }

  Ok(serde_json::json!({
    "quantized": quantized,
    "mins": mins,
    "ranges": ranges,
  }))
}

// ---------------------------------------------------------------------------
// search:cosine
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct CosineScore {
  index: usize,
  score: f64,
}

async fn search_cosine(payload: Value) -> TaskResult {
  let query: Vec<f64> = serde_json::from_value(payload["query"].clone())
    .map_err(|e| format!("search:cosine query: {e}"))?;
  let vectors: Vec<Vec<f64>> = serde_json::from_value(payload["vectors"].clone())
    .map_err(|e| format!("search:cosine vectors: {e}"))?;
  let top_k = payload["topK"].as_u64().unwrap_or(10) as usize;

  let q_norm: f64 = query.iter().map(|x| x * x).sum::<f64>().sqrt();
  if q_norm < 1e-10 {
    return Ok(Value::Array(vec![]));
  }

  let mut scores: Vec<CosineScore> = vectors.iter().enumerate().map(|(idx, vec)| {
    let mut dot = 0.0f64;
    for (q, v) in query.iter().zip(vec.iter()) {
      dot += q * v;
    }
    let v_norm: f64 = vec.iter().map(|v| v * v).sum::<f64>().sqrt();
    let sim = if v_norm < 1e-10 { 0.0 } else { dot / (q_norm * v_norm) };
    CosineScore { index: idx, score: sim }
  }).collect();

  scores.sort_by(|a, b| b.score.total_cmp(&a.score));
  scores.truncate(top_k);
  serde_json::to_value(scores).map_err(|e| e.to_string())
}