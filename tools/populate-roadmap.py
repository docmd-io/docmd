import subprocess
import json

PROJECT_ID = "PVT_kwDODuU0PM4Bt2D5"
STATUS_FIELD = "PVTSSF_lADODuU0PM4Bt2D5zhr9aS0"
TRACK_FIELD = "PVTSSF_lADODuU0PM4Bt2D5zhr9a84"
PRIORITY_FIELD = "PVTSSF_lADODuU0PM4Bt2D5zhr9a_E"
RELEASE_FIELD = "PVTSSF_lADODuU0PM4Bt2D5zhr9bDI"

STATUS = {"Todo": "f75ad846", "In Progress": "47fc9ee4", "Done": "98236657"}
TRACKS = {
    "Core": "1afd6f3f",
    "Plugins": "cbcc0441",
    "UI": "9b1baf53",
    "i18n": "7b89d6a3",
    "Engines": "4c9961ca",
    "Docs": "a94d7f96",
    "DevOps": "ce9703ee"
}
PRIORITIES = {
    "P0": "5fb57059",
    "P1": "2d2ca135",
    "P2": "94fcef50",
    "P3": "6438a911"
}
RELEASES = {
    "v0.10.0": "1da962ff",
    "v0.10.2": "695233aa",
    "v0.10.3": "dae172c4",
    "v0.11.0": "9ff3de54",
    "v1.0.0": "f5f5a768",
    "Future": "ed55b793"
}

items_to_add = [
    {
        "title": "feat(health): Health Checker (Broken Links, SEO, Missing Headings)",
        "body": "Static analysis and build validation plugin to detect broken internal links, missing assets, heading hierarchy flaws, and SEO meta tags.",
        "status": "Done",
        "track": "Plugins",
        "priority": "P2",
        "release": "v0.10.0"
    },
    {
        "title": "feat(icons): Iconify Universal Icons Plugin",
        "body": "First-class integration for over 200,000 open source vector icons from Iconify without adding client bundle weight.",
        "status": "Done",
        "track": "Plugins",
        "priority": "P2",
        "release": "v0.10.0"
    },
    {
        "title": "feat(ui): Sticky Table Headers container styling",
        "body": "Sticky table header rows with overflow protection and scroll synchronization for wide technical documentation tables (#295).",
        "status": "Done",
        "track": "UI",
        "priority": "P2",
        "release": "v0.10.2"
    },
    {
        "title": "feat(templates): Templates Marketplace & Community Showcase",
        "body": "Public directory and installation command for official and community themes/templates (Summer, Minimal, Developer docs).",
        "status": "Todo",
        "track": "Plugins",
        "priority": "P1",
        "release": "v0.11.0"
    },
    {
        "title": "feat(ai): docmd AI Assistant V3 (Monitor & Background Loop)",
        "body": "Autonomous documentation audit assistant with real-time editing suggestions, terminology consistency checks, and context-aware tools.",
        "status": "Todo",
        "track": "Core",
        "priority": "P1",
        "release": "v0.11.0"
    },
    {
        "title": "feat(auth): Protected Documentation & Role-Based Access Control (RBAC)",
        "body": "Configurable authentication gate for private internal company documentation, team roles, and session tokens.",
        "status": "Todo",
        "track": "Core",
        "priority": "P1",
        "release": "v0.11.0"
    },
    {
        "title": "feat(bridge): docmd Bridge – MkDocs compatibility engine",
        "body": "Zero-friction migration bridge supporting mkdocs.yml configuration, Python plugin workflows, snippet includes, and Markdown extensions (Discussion #19).",
        "status": "Todo",
        "track": "Engines",
        "priority": "P1",
        "release": "v0.11.0"
    },
    {
        "title": "feat(analytics): Docs Insights & Content Analytics Engine",
        "body": "Privacy-first reader engagement tracking, popular search queries, high-dropoff pages, and documentation performance metrics.",
        "status": "Todo",
        "track": "Plugins",
        "priority": "P2",
        "release": "v0.11.0"
    },
    {
        "title": "feat(search): Search V4 (Search Analytics, Typo Correction & Insights)",
        "body": "Next-generation offline search with query analytics, fuzzy typo correction, synonym matching, and localized index boosts.",
        "status": "Todo",
        "track": "Plugins",
        "priority": "P2",
        "release": "Future"
    },
    {
        "title": "feat(feedback): Native Page Feedback & Reader Helpfulness Widget",
        "body": "Lightweight, zero-database feedback container widget (helpful yes/no + written suggestions) committed back to repository.",
        "status": "Todo",
        "track": "Plugins",
        "priority": "P2",
        "release": "Future"
    },
    {
        "title": "feat(autolink): Bi-directional Wiki & Docs Auto-link Detection",
        "body": "Automatic discovery and linking of related concepts, glossary terms, and cross-document references without manual link tags.",
        "status": "Todo",
        "track": "Core",
        "priority": "P2",
        "release": "Future"
    },
    {
        "title": "feat(publishing): Unified Publishing System (Docs + Blog + Changelogs)",
        "body": "Unified static compilation engine supporting developer blogs, chronological release notes, and documentation under a single site structure.",
        "status": "Todo",
        "track": "Core",
        "priority": "P2",
        "release": "v1.0.0"
    },
    {
        "title": "feat(marketplace): Platform Extensions (VS Code, GitHub App, Cloud Marketplace)",
        "body": "Ecosystem extensions for VS Code live authoring, automated GitHub PR doc checks, and 1-click cloud deployments.",
        "status": "Todo",
        "track": "DevOps",
        "priority": "P3",
        "release": "Future"
    }
]

def main():
    print(f"Adding {len(items_to_add)} roadmap items to Project #2...")
    for item in items_to_add:
        # 1. Create draft issue
        title_esc = item["title"].replace('"', '\\"')
        body_esc = item["body"].replace('"', '\\"')
        q_create = f'''
        mutation {{
          addProjectV2DraftIssue(input: {{
            projectId: "{PROJECT_ID}"
            title: "{title_esc}"
            body: "{body_esc}"
          }}) {{
            projectItem {{
              id
            }}
          }}
        }}
        '''
        res = json.loads(subprocess.check_output(["gh", "api", "graphql", "-f", f"query={q_create}"]))
        item_id = res["data"]["addProjectV2DraftIssue"]["projectItem"]["id"]
        
        # 2. Update fields
        status_id = STATUS[item["status"]]
        track_id = TRACKS[item["track"]]
        priority_id = PRIORITIES[item["priority"]]
        release_id = RELEASES[item["release"]]
        
        q_fields = f'''
        mutation {{
          m_status: updateProjectV2ItemFieldValue(input: {{
            projectId: "{PROJECT_ID}"
            itemId: "{item_id}"
            fieldId: "{STATUS_FIELD}"
            value: {{ singleSelectOptionId: "{status_id}" }}
          }}) {{ projectV2Item {{ id }} }}
          m_track: updateProjectV2ItemFieldValue(input: {{
            projectId: "{PROJECT_ID}"
            itemId: "{item_id}"
            fieldId: "{TRACK_FIELD}"
            value: {{ singleSelectOptionId: "{track_id}" }}
          }}) {{ projectV2Item {{ id }} }}
          m_priority: updateProjectV2ItemFieldValue(input: {{
            projectId: "{PROJECT_ID}"
            itemId: "{item_id}"
            fieldId: "{PRIORITY_FIELD}"
            value: {{ singleSelectOptionId: "{priority_id}" }}
          }}) {{ projectV2Item {{ id }} }}
          m_release: updateProjectV2ItemFieldValue(input: {{
            projectId: "{PROJECT_ID}"
            itemId: "{item_id}"
            fieldId: "{RELEASE_FIELD}"
            value: {{ singleSelectOptionId: "{release_id}" }}
          }}) {{ projectV2Item {{ id }} }}
        }}
        '''
        subprocess.check_output(["gh", "api", "graphql", "-f", f"query={q_fields}"])
        print(f"✓ Added: {item['title']} [{item['release']}] ({item['status']})")

if __name__ == "__main__":
    main()
