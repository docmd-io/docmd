import subprocess
import json
import sys

def sync_repo_labels(repo):
    renames_map = {
        # docmd variant
        "Bug": {"name": "type: bug", "color": "fca5a5", "desc": "Something isn't working as expected"},
        "Feature / Enhancement": {"name": "type: feature", "color": "86efac", "desc": "New feature or enhancement request"},
        "Documentation": {"name": "type: docs", "color": "93c5fd", "desc": "Improvements, fixes, or additions to documentation"},
        "Query": {"name": "type: question", "color": "fed7aa", "desc": "Questions, inquiries, or discussions"},
        "Dependencies": {"name": "type: dependencies", "color": "cbd5e1", "desc": "Pull requests that update dependencies"},
        "Good First Issue": {"name": "status: good first issue", "color": "c4b5fd", "desc": "Good for newcomers to the project"},
        "Help Needed": {"name": "status: help wanted", "color": "fde047", "desc": "Extra attention or community help is needed"},
        "Duplicate": {"name": "status: duplicate", "color": "e2e8f0", "desc": "This issue or pull request already exists"},
        "Invalid": {"name": "status: invalid", "color": "cbd5e1", "desc": "This doesn't seem right or reproducible"},
        "Wontfix": {"name": "status: wontfix", "color": "f1f5f9", "desc": "This will not be worked on"},
        "By Design": {"name": "status: by design", "color": "e2e8f0", "desc": "Expected behavior according to current design"},
        "github_actions": {"name": "track: devops", "color": "c7d2fe", "desc": "CI/CD, GitHub Actions, workflows, and automation"},
        "Javascript": {"name": "track: core", "color": "a5b4fc", "desc": "Core CLI, runtime, architecture, and bundling"},

        # docs repo lowercase variants
        "bug": {"name": "type: bug", "color": "fca5a5", "desc": "Something isn't working as expected"},
        "enhancement": {"name": "type: feature", "color": "86efac", "desc": "New feature or enhancement request"},
        "documentation": {"name": "type: docs", "color": "93c5fd", "desc": "Improvements, fixes, or additions to documentation"},
        "question": {"name": "type: question", "color": "fed7aa", "desc": "Questions, inquiries, or discussions"},
        "dependencies": {"name": "type: dependencies", "color": "cbd5e1", "desc": "Pull requests that update dependencies"},
        "good first issue": {"name": "status: good first issue", "color": "c4b5fd", "desc": "Good for newcomers to the project"},
        "help wanted": {"name": "status: help wanted", "color": "fde047", "desc": "Extra attention or community help is needed"},
        "duplicate": {"name": "status: duplicate", "color": "e2e8f0", "desc": "This issue or pull request already exists"},
        "invalid": {"name": "status: invalid", "color": "cbd5e1", "desc": "This doesn't seem right or reproducible"},
        "wontfix": {"name": "status: wontfix", "color": "f1f5f9", "desc": "This will not be worked on"},
        "javascript": {"name": "track: core", "color": "a5b4fc", "desc": "Core CLI, runtime, architecture, and bundling"}
    }

    all_labels = [
        {"name": "type: bug", "color": "fca5a5", "desc": "Something isn't working as expected"},
        {"name": "type: feature", "color": "86efac", "desc": "New feature or enhancement request"},
        {"name": "type: docs", "color": "93c5fd", "desc": "Improvements, fixes, or additions to documentation"},
        {"name": "type: question", "color": "fed7aa", "desc": "Questions, inquiries, or discussions"},
        {"name": "type: dependencies", "color": "cbd5e1", "desc": "Pull requests that update dependencies"},
        {"name": "type: maintenance", "color": "e2e8f0", "desc": "Chores, refactoring, code quality, and cleanup"},
        {"name": "type: performance", "color": "fed7aa", "desc": "Performance improvements and optimizations"},

        {"name": "track: core", "color": "a5b4fc", "desc": "Core CLI, runtime, architecture, and bundling"},
        {"name": "track: plugins", "color": "d8b4fe", "desc": "Plugins, plugin API, extensions, and lifecycle"},
        {"name": "track: ui", "color": "fbcfe8", "desc": "UI, themes, templates, CSS, and web components"},
        {"name": "track: i18n", "color": "99f6e4", "desc": "Internationalization, locales, translations, and RTL"},
        {"name": "track: engines", "color": "fde68a", "desc": "Execution engines (Rust, Python, Node) and performance"},
        {"name": "track: devops", "color": "c7d2fe", "desc": "CI/CD, GitHub Actions, workflows, and automation"},
        {"name": "track: docs", "color": "bae6fd", "desc": "Documentation site, guides, and examples"},

        {"name": "priority: p0-urgent", "color": "fda4af", "desc": "Urgent blocker - immediate attention required"},
        {"name": "priority: p1-high", "color": "fdba74", "desc": "High priority - scheduled for upcoming release"},
        {"name": "priority: p2-normal", "color": "fef08a", "desc": "Normal priority - standard queue"},
        {"name": "priority: p3-low", "color": "e2e8f0", "desc": "Low priority - nice to have"},

        {"name": "release: v0.10.3", "color": "bfdbfe", "desc": "Targeted for v0.10.3 release"},
        {"name": "release: v0.11.0", "color": "ddd6fe", "desc": "Targeted for v0.11.0 release"},
        {"name": "release: v1.0.0", "color": "bbf7d0", "desc": "Targeted for v1.0.0 release"},
        {"name": "release: future", "color": "f1f5f9", "desc": "Planned for a future milestone"},

        {"name": "status: good first issue", "color": "c4b5fd", "desc": "Good for newcomers to the project"},
        {"name": "status: help wanted", "color": "fde047", "desc": "Extra attention or community help is needed"},
        {"name": "status: duplicate", "color": "e2e8f0", "desc": "This issue or pull request already exists"},
        {"name": "status: invalid", "color": "cbd5e1", "desc": "This doesn't seem right or reproducible"},
        {"name": "status: wontfix", "color": "f1f5f9", "desc": "This will not be worked on"},
        {"name": "status: by design", "color": "e2e8f0", "desc": "Expected behavior according to current design"},
        {"name": "status: needs triage", "color": "fef08a", "desc": "Needs initial review and categorization"},
        {"name": "status: blocked", "color": "fecdd3", "desc": "Blocked by an upstream dependency or issue"}
    ]

    print(f"\n==================== Syncing {repo} ====================")
    # Get current labels
    out = subprocess.check_output(["gh", "label", "list", "--repo", repo, "--limit", "100", "--json", "name,color,description"]).decode()
    existing = {item["name"]: item for item in json.loads(out)}

    # Step 1: Rename old labels in-place
    for old_name, meta in renames_map.items():
        if old_name in existing:
            # If the target name already exists, skip rename or handle
            target_name = meta["name"]
            if target_name in existing and target_name != old_name:
                print(f"Target '{target_name}' already exists, updating {old_name} color/desc...")
                subprocess.run(["gh", "label", "edit", old_name, "--repo", repo, "--color", meta["color"], "--description", meta["desc"]])
            else:
                print(f"Renaming in-place: '{old_name}' -> '{target_name}'")
                subprocess.run(["gh", "label", "edit", old_name, "--repo", repo, "--name", target_name, "--color", meta["color"], "--description", meta["desc"]], check=True)
                # update local tracking
                existing.pop(old_name)
                existing[target_name] = meta

    # Step 2: Ensure all standard labels exist with modern colors
    for meta in all_labels:
        label_name = meta["name"]
        if label_name in existing:
            # update color & description to match standard
            print(f"Updating '{label_name}' to modern pastel color #{meta['color']}...")
            subprocess.run(["gh", "label", "edit", label_name, "--repo", repo, "--color", meta["color"], "--description", meta["desc"]], check=True)
        else:
            print(f"Creating new label '{label_name}' (#{meta['color']})...")
            subprocess.run(["gh", "label", "create", label_name, "--repo", repo, "--color", meta["color"], "--description", meta["desc"]], check=True)

if __name__ == "__main__":
    repos = sys.argv[1:] if len(sys.argv) > 1 else ["docmd-io/docmd", "docmd-io/docs"]
    for r in repos:
        sync_repo_labels(r)
