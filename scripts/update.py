"""FamilyPantry: apply a verified release to the owner's dedicated main branch."""
from pathlib import Path
import argparse, re, subprocess, sys, shutil, json, time, webbrowser, os
import release

ROOT = release.ROOT
VERSION = release.VERSION
DEFAULT = r"D:\_GitHub_Owner_WorkSpace\_FamilyPantry_Github"
SLUG = "tschiyu/FamilyPantry"
URL = "https://github.com/" + SLUG + ".git"
OBSOLETE = ["tools/update.sh"]


class UpdateError(RuntimeError):
    pass


class Repository:
    def __init__(self, path, report=False):
        self.path = path.resolve()
        if Path(self.git("rev-parse", "--show-toplevel").strip()).resolve() != self.path:
            raise UpdateError("Select the root of the Git working directory.")
        self.check_origin(report)

    def check_origin(self, report=False):
        if "origin" not in self.git("remote").splitlines():
            raise OriginError("No origin configured. No remote changed.")
        fetch = self.git("remote", "get-url", "--all", "origin").splitlines()
        push = self.git("remote", "get-url", "--push", "--all", "origin").splitlines()
        if report:
            print("Fetch:", describe(fetch))
            print("Push: ", describe(push))
        if len(fetch) != 1 or len(push) != 1:
            raise OriginError("Expected one fetch URL and one push URL for origin.")
        for action, url in (("fetch", fetch[0]), ("push", push[0])):
            if not matches(url):
                raise OriginError(
                    f"Expected origin {URL}. Check {action}: {describe([url])}. No remote changed."
                )

    def git(self, *args, capture=True):
        # Git emits UTF-8 repository text. Capture bytes to avoid the Windows
        # locale-dependent subprocess reader (CP950 on Traditional Chinese PCs).
        result = subprocess.run(
            ["git", "--no-pager", "-C", str(self.path), *args], check=True, capture_output=capture
        )
        if not capture:
            return ""
        try:
            return result.stdout.decode("utf-8", errors="strict")
        except (UnicodeDecodeError, AttributeError) as exc:
            # Fail closed: never use lossy text to verify paths, refs or versions.
            raise UpdateError(
                "Cannot decode Git output as UTF-8 ("
                + args[0]
                + "). Update stopped; inspect repository encoding."
            ) from exc

    def head(self):
        return self.git("rev-parse", "--revs-only", "HEAD").strip() or None

    def remote_head(self):
        self.check_origin()
        refs = self.git("ls-remote", "--heads", "origin").splitlines()
        if not refs:
            return None
        main = [row.split()[0] for row in refs if row.split()[-1] == "refs/heads/main"]
        if len(main) != 1:
            raise UpdateError("GitHub has branches but no main. Check the default branch.")
        return main[0]

    def fetch(self):
        if self.remote_head() is None:
            return None
        self.git("fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main", capture=False)
        sha = self.git("rev-parse", "refs/remotes/origin/main").strip()
        if self.remote_head() != sha:
            raise UpdateError("GitHub main changed during fetch; run again.")
        return sha

    def check_branch(self):
        if self.git("branch", "--show-current").strip() != "main":
            raise UpdateError("Switch to main first (detached HEAD is not supported).")
        for name in (
            "MERGE_HEAD",
            "CHERRY_PICK_HEAD",
            "REVERT_HEAD",
            "rebase-merge",
            "rebase-apply",
            "sequencer",
            "BISECT_START",
        ):
            path = Path(self.git("rev-parse", "--git-path", name).strip())
            if not path.is_absolute():
                path = self.path / path
            if path.exists():
                raise UpdateError("Git operation in progress: " + name)
        if any(
            x and (x[0] == "S" or x[0].islower()) for x in self.git("ls-files", "-v", "-z").split("\0")
        ):
            raise UpdateError(
                "Hidden/skip-worktree tracked files detected; disable sparse checkout or hidden index flags first."
            )

    def status(self):
        return self.git("status", "--porcelain=v1", "--untracked-files=all", "--ignore-submodules=none")

    def clean(self):
        self.check_branch()
        if self.status().strip():
            raise UpdateError(
                "Working tree not clean (including untracked files). Back up or resolve changes before continuing."
            )

    def equal(self, sha):
        self.clean()
        if self.head() != sha or self.remote_head() != sha:
            raise UpdateError("Local HEAD or live origin/main changed; no release files will be copied.")

    def sync(self):
        self.clean()
        sha = self.fetch()
        self.clean()
        local = self.head()
        if sha is None and local is not None:
            raise UpdateError("Remote main is empty, but local commits exist. Review them first.")
        if local is None and sha is not None:
            self.git("checkout", "--no-overwrite-ignore", "-b", "main", "--track", "origin/main", capture=False)
        elif local != sha:
            result = subprocess.run(
                ["git", "-C", str(self.path), "merge-base", "--is-ancestor", local, sha]
            )
            if result.returncode != 0:
                raise UpdateError(
                    "Local main is ahead of or diverged from GitHub. No automatic reset, rebase, stash or push. Review commits first."
                )
            # --no-overwrite-ignore prevents the merge silently replacing ignored files.
            self.git("merge", "--ff-only", "--no-overwrite-ignore", sha, capture=False)
        self.equal(sha)
        print("[PASS] Local HEAD = GitHub origin/main = " + (sha or "(empty)"))
        print("[PASS] Working tree clean; synchronized tracked content.")
        return sha


def version(text):
    if not re.fullmatch(r"V?\d+\.\d+\.\d+", text.strip()):
        raise UpdateError("Unexpected FamilyPantry version.")
    return tuple(map(int, text.strip().lstrip("V").split(".")))


def preflight(repo, paths, base):
    managed = {p.as_posix() for p in paths}
    tracked = set(repo.git("ls-files", "-z").split("\0")) - {""}
    if any(p.startswith("supabase/migrations/") and p not in managed for p in tracked):
        raise UpdateError(
            "GitHub contains additional migrations not in this ZIP. Obtain the latest release."
        )
    if ".family-pantry" not in tracked:
        if tracked - {"README.md", "LICENSE", "LICENSE.md", ".gitignore", ".gitattributes"}:
            raise UpdateError("Expected a new repository or an existing FamilyPantry release.")
    else:
        old = repo.git("show", base + ":.family-pantry").strip()
        if version(VERSION) <= version(old):
            raise UpdateError("GitHub already has " + old + ". Use --sync-only or a newer release.")
    for rel in paths:
        src = ROOT / rel
        dst = repo.path / rel
        name = rel.as_posix()
        if not src.is_file() or src.is_symlink():
            raise UpdateError("Missing/unsafe release file: " + name)
        if (
            dst.resolve() != dst.absolute()
            or dst.is_symlink()
            or any(p.is_symlink() for p in dst.parents if p != repo.path.parent)
        ):
            raise UpdateError("Refusing symlink: " + name)
        if dst.exists() and (name not in tracked or not dst.is_file()):
            raise UpdateError("Untracked/ignored file or directory collides with release: " + name)
        if name.startswith("supabase/migrations/") and name in tracked:
            old = subprocess.run(
                ["git", "-C", str(repo.path), "show", base + ":" + name], capture_output=True, check=True
            ).stdout
            if old.replace(b"\r\n", b"\n") != src.read_bytes().replace(b"\r\n", b"\n"):
                raise UpdateError("Existing migration differs: " + name)
    return tracked


def ensure_remote(repo, base):
    if repo.remote_head() != base:
        raise UpdateError(
            "GitHub main changed since synchronization. Stop; local changes are retained. Review and reconcile on the latest main."
        )


class OriginError(UpdateError):
    pass


# Only the explicitly named repository on GitHub. Do not include credentials in diagnostics.
REMOTE = re.compile(
    r"(?P<proto>https://(?:[a-z0-9][a-z0-9-]{0,38}@)?github\.com(?::443)?/|"
    r"git@github\.com:|ssh://git@github\.com(?::22)?/|ssh://git@ssh\.github\.com:443/)"
    r"(?P<owner>[a-z0-9-]{1,39})/(?P<repo>[a-z0-9_.-]{1,100}?)(?:\.git)?/?",
    re.IGNORECASE | re.ASCII,
)


def matches(url):
    m = REMOTE.fullmatch(url)
    return bool(m and (m["owner"] + "/" + m["repo"]).lower() == SLUG.lower())


def describe(urls):
    if len(urls) != 1:
        return f"{len(urls)} URLs (expected exactly one)"
    m = REMOTE.fullmatch(urls[0])
    if not m:
        return "Unsupported URL, host, port or embedded credential (value hidden)"
    protocol = "HTTPS" if m["proto"].lower().startswith("https:") else "SSH"
    return f'{protocol} github.com/{m["owner"]}/{m["repo"]}'


def select_target(target, check_only):
    if target == ROOT or target in ROOT.parents or ROOT in target.parents:
        raise UpdateError("Keep the extracted ZIP and target directory separate.")
    try:
        if (target / ".git").exists():
            Repository(target, report=True)
            return target, True
        if target.exists() and (not target.is_dir() or any(target.iterdir())):
            raise OriginError("Not a Git root or empty directory.")
        if check_only:
            raise UpdateError("No local repository yet. No changes made.")
        return target, False
    except OriginError as exc:
        if check_only:
            raise
        print("[STOP]", exc)
        other = target.with_name(target.name + "_clean")
        if (other.exists() or other.is_symlink() or other.resolve() != other
                or other == ROOT or other in ROOT.parents or ROOT in other.parents):
            raise UpdateError("Choose a different empty directory at the first prompt.")
        print("Original directory unchanged. Optional NEW working directory:", other)
        print("This will not include any changes or commits from the original folder.")
        if input("Use fresh folder for tschiyu/FamilyPantry? [F/N] ").strip().lower() != "f":
            raise UpdateError("Cancelled. No files or remotes changed.")
        return other, False


def watch(name, commit):
    url = "https://github.com/" + name + "/actions"
    print("GitHub Actions:", url)
    print("Push starts the workflow. Deployment is complete only when build, database and deploy succeed.")
    if (
        shutil.which("gh")
        and subprocess.run(
            ["gh", "auth", "status", "--hostname", "github.com"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        ).returncode
        == 0
    ):
        try:
            for i in range(12):
                result = subprocess.run(
                    [
                        "gh",
                        "run",
                        "list",
                        "--repo",
                        name,
                        "--commit",
                        commit,
                        "--workflow",
                        "deploy.yml",
                        "--event",
                        "push",
                        "--json",
                        "databaseId,headSha",
                        "--limit",
                        "3",
                    ],
                    capture_output=True,
                    timeout=20,
                )
                if result.returncode:
                    break
                run = next((r for r in json.loads(result.stdout) if r["headSha"] == commit), None)
                if run:
                    print("Watching:", url + "/runs/" + str(run["databaseId"]), flush=True)
                    code = subprocess.run(
                        [
                            "gh",
                            "run",
                            "watch",
                            str(run["databaseId"]),
                            "--repo",
                            name,
                            "--interval",
                            "8",
                            "--exit-status",
                        ],
                        timeout=1800,
                    ).returncode
                    if code:
                        raise UpdateError(
                            "Push succeeded. Workflow failed or monitoring stopped. Check the Actions run."
                        )
                    print("[PASS] GitHub Actions completed successfully.")
                    return
                time.sleep(4)
        except (subprocess.TimeoutExpired, ValueError, OSError):
            pass
    print("Push verified. Deployment status unconfirmed. Open the Actions run for this commit.")
    if sys.platform == "win32":
        webbrowser.open(url)


def publish(repo):
    release.validate()
    paths = [Path(s) for s in release.FILES + [release.LOCK]]
    base = repo.sync()
    tracked = preflight(repo, paths, base)
    obsolete = sorted(tracked.intersection(OBSOLETE))
    for name in obsolete:
        p = repo.path / name
        if p.resolve() != p.absolute() or not p.is_file():
            raise UpdateError("Check obsolete file: " + name)
    repo.equal(base)
    print("[STEP] Copying verified files and removing obsolete tracked paths.")
    for rel in paths:
        dst = repo.path / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, dst)
    if obsolete:
        repo.git("rm", "--", *obsolete, capture=False)
    allowed = {p.as_posix() for p in paths} | set(obsolete)
    retained = sorted(tracked - allowed)
    if retained:
        print("Other tracked files kept:", len(retained))
    ensure_remote(repo, base)
    repo.git("add", "--", *[p.as_posix() for p in paths], capture=False)
    repo.git("diff", "--cached", "--stat", capture=False)
    repo.check_branch()
    if repo.head() != base:
        raise UpdateError("Local HEAD changed during update.")
    staged = set(repo.git("diff", "--cached", "--no-renames", "--name-only", "-z").split("\0")) - {""}
    if (
        not staged
        or not staged <= allowed
        or repo.git("diff", "--name-only", "-z").strip("\0")
        or repo.git("ls-files", "--others", "--exclude-standard", "-z").strip("\0")
    ):
        raise UpdateError("Unexpected staged, unstaged or untracked changes. Inspect working tree.")
    ensure_remote(repo, base)
    identity = []
    for key, fallback in [("user.name", "FamilyPantry"), ("user.email", "tschiyu@users.noreply.github.com")]:
        check = subprocess.run(["git", "-C", str(repo.path), "config", "--get", key], capture_output=True)
        if not check.stdout.strip():
            identity.extend(["-c", key + "=" + fallback])
    repo.git(*identity, "commit", "-m", f"Release FamilyPantry V{VERSION}", capture=False)
    commit = repo.head()
    parents = repo.git("rev-list", "--parents", "-1", commit).split()[1:]
    if parents != ([base] if base else []):
        raise UpdateError("Unexpected commit parent.")
    changed = set(repo.git("diff-tree", "--root", "-r", "--no-commit-id", "--no-renames",
                           "--name-only", "-z", commit).split("\0")) - {""}
    if not changed <= allowed:
        raise UpdateError("Unexpected files in commit. Inspect before pushing.")
    for rel in paths:
        name = rel.as_posix()
        if release.digest(name, repo.path) != release.digest(name):
            raise UpdateError("Copied content differs: " + name)
    repo.clean()
    ensure_remote(repo, base)
    print("[STEP] Non-force push to origin/main.")
    repo.check_origin()
    repo.git("-c", "push.followTags=false", "-c", "remote.origin.mirror=false", "push", "origin", commit + ":refs/heads/main", capture=False)
    if repo.fetch() != commit:
        raise UpdateError("Remote has advanced. Check GitHub history.")
    repo.git("branch", "--set-upstream-to=origin/main", "main")
    repo.equal(commit)
    print("[PASS] Local HEAD = GitHub main:", commit)
    return commit


def main():
    parser = argparse.ArgumentParser(description="FamilyPantry release updater")
    parser.add_argument("target", nargs="?")
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--check-origin", action="store_true", help="Inspect only, without network access.")
    options.add_argument("--sync-only", action="store_true", help="Fetch and fast-forward only.")
    args = parser.parse_args()
    if not shutil.which("git"):
        raise UpdateError("Install Git for Windows first.")
    for key in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR"):
        if os.environ.get(key):
            raise UpdateError("Unset " + key + " before starting the updater.")
    answer = args.target or input(f"Git working directory [{DEFAULT}]: ").strip().strip('"') or DEFAULT
    target = Path(answer).resolve()
    print("Selected:", target, "\nExpected:", SLUG)
    target, existing = select_target(target, args.check_origin)
    if args.check_origin:
        print("[PASS] Both URLs match " + SLUG + ". Local check only. No changes made.")
        return 0
    if not args.sync_only:
        release.validate()
    print("Target:", target, "\nRepository:", SLUG, "\nBranch: main")
    if not existing:
        print("First run: create local checkout for this existing GitHub repository.")
    if args.sync_only:
        print("Plan: fetch and fast-forward only. No commit or push.")
    else:
        print("Plan: verify ZIP -> sync -> update files -> commit -> push -> Actions")
        print("Retire old tracked updater only:", ", ".join(OBSOLETE))
    if input("Execute all steps? [y/N] ").strip().lower() != "y":
        print("Cancelled.")
        return 0
    if not existing:
        target.mkdir(parents=True, exist_ok=True)
        if any(target.iterdir()):
            raise UpdateError("Target changed during confirmation.")
        subprocess.run(["git", "init", "--initial-branch=main", str(target)], check=True)
        subprocess.run(["git", "-C", str(target), "remote", "add", "origin", URL], check=True)
    repo = Repository(target)
    if args.sync_only:
        repo.sync()
        return 0
    commit = publish(repo)
    watch(SLUG, commit)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, EOFError) as e:
        print("Update stopped:", e)
        if isinstance(e, subprocess.CalledProcessError) and e.stderr:
            print(
                re.sub(
                    r"(?i)https?://[^/\s]*@", "https://", e.stderr.decode("utf8", errors="replace")
                ).strip()
            )
        sys.exit(1)
