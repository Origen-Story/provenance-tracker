# Releasing

How a release is made and how anyone can check one. Why it works this way is decision D95 in [decisions.md](decisions.md).

A release is a version tag signed with the maintainer's SSH key. Pushing it runs [`.github/workflows/release.yml`](../.github/workflows/release.yml), which checks the tag, runs the tests, makes the files, attests them and publishes the GitHub release. Nothing is published to npm: the app is run from a clone.

| File                                         | What it is                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `provenance-tracker-<version>-source.tar.gz` | The source at the tag (`git archive`). GitHub's own "Source code" downloads are not attested; this one is. |
| `provenance-tracker-viewer-<version>.zip`    | The public viewer a site hosts: `public-viewer/src/`, `viewer.css`, its README and the licence.            |
| `provenance-tracker-<version>.cdx.json`      | A CycloneDX SBOM: every package the lockfile installs, with its version (`npm sbom`).                      |
| `SHA256SUMS`                                 | The SHA-256 of each file above.                                                                            |

Every file is attested: GitHub keeps a statement, signed through Sigstore, that this workflow built it from this tag at this commit.

Commands below are for PowerShell, run in the main checkout.

## Once: a signing key

1. Make the key. Give it a passphrase; Git asks for it each time it signs.

   ```powershell
   ssh-keygen -t ed25519 -C "git signing" -f "$HOME\.ssh\git_signing_ed25519"
   ```

2. Add the public half to GitHub as a **signing** key (not an authentication key), so GitHub shows the tag as Verified. On github.com: Settings, SSH and GPG keys, New SSH key, Key type "Signing Key", and paste the contents of `git_signing_ed25519.pub`. Or with the GitHub CLI:

   ```powershell
   gh auth refresh -h github.com -s admin:ssh_signing_key
   gh ssh-key add "$HOME\.ssh\git_signing_ed25519.pub" --type signing --title "git signing"
   ```

3. Tell Git to sign tags with it, in this checkout:

   ```powershell
   git config gpg.format ssh
   git config user.signingkey "$HOME\.ssh\git_signing_ed25519.pub"
   git config tag.gpgSign true
   git config gpg.ssh.allowedSignersFile .github/allowed_signers
   ```

4. Add the public key to `.github/allowed_signers`, by pull request. The workflow reads that file from `main` and makes no release from a tag none of its keys signed. The email is the one your tags carry (`git config user.email`):

   ```powershell
   git switch -c release/signing-key origin/main
   $email = git config user.email
   $key = Get-Content "$HOME\.ssh\git_signing_ed25519.pub"
   Add-Content .github\allowed_signers ($email + ' namespaces="git" ' + $key)
   git add .github/allowed_signers
   git commit -s -m "Add the release signing key"
   git push -u origin release/signing-key
   gh pr create --fill
   ```

   Only the `.pub` file's contents go in. The private key stays in `.ssh` and is never copied anywhere.

Worth considering on GitHub, once: Settings, General, Releases, **Enable release immutability**. A published release's files and tag can then not be changed or moved, by anyone.

## Each release

1. **Prepare it by pull request.** Date the version's section in `CHANGELOG.md` (`## [0.3.0] - Unreleased` becomes `## [0.3.0] - 2026-12-10`). For a later version, also change `"version"` in `package.json`, `packages/core/package.json` and `packages/core-node/package.json`, and the two `"@provenancetracker/core"` dependency lines (root and core-node), then run `npm install` to update `package-lock.json`. The tests check that the three versions agree and that `CHANGELOG.md` has their section.

2. **Rehearse it (optional).** Once that is merged, run the workflow on `main` by hand. It checks the versions and the notes, runs the tests, and lists the files and their SHA-256 in the run's summary; it attests and publishes nothing.

   ```powershell
   gh workflow run release.yml --ref main
   gh run watch
   ```

3. **Tag and push.**

   ```powershell
   git switch main
   git pull --ff-only
   git tag -s v0.3.0 -m "Provenance Tracker 0.3.0"
   git verify-tag v0.3.0
   git push origin v0.3.0
   ```

   `git verify-tag` should say `Good "git" signature for <your email>`.

4. **Watch the run**, then look at the release.

   ```powershell
   gh run watch
   gh release view v0.3.0 --web
   ```

## Checking a release

Anyone can check a downloaded file with the [GitHub CLI](https://cli.github.com):

```powershell
gh release download v0.3.0 --dir "$HOME\Downloads\provenance-tracker-0.3.0"
gh attestation verify "$HOME\Downloads\provenance-tracker-0.3.0\provenance-tracker-0.3.0-source.tar.gz" --repo Origen-Story/provenance-tracker
```

It should end with `✓ Verification succeeded!` and name `.github/workflows/release.yml` at `refs/tags/v0.3.0`. Stricter, naming the workflow and the tag:

```powershell
gh attestation verify "$HOME\Downloads\provenance-tracker-0.3.0\provenance-tracker-0.3.0-source.tar.gz" --repo Origen-Story/provenance-tracker --signer-workflow Origen-Story/provenance-tracker/.github/workflows/release.yml --source-ref refs/tags/v0.3.0
```

And the tag, in a clone:

```powershell
git fetch origin tag v0.3.0
git -c gpg.ssh.allowedSignersFile=.github/allowed_signers verify-tag v0.3.0
```

On GitHub the tag also shows **Verified**, because its key is a signing key on the maintainer's account.

## If the workflow fails

Read the failed step in the run (`gh run view --log-failed`). Its message says what to fix.

- **The tag check failed** ("no key yet", "not on main", "lightweight tag", a bad signature). Nothing was published. If the fix is outside the tagged commit (the key in `allowed_signers` on `main`, say), merge it and run the failed jobs again; the tag check reads `main` as it is then:

  ```powershell
  gh run rerun <run id> --failed
  ```

- **The notes or versions check failed, or the tests or build did.** Nothing was published, but the tag is public. Fix it on `main` by pull request and release the next patch version (`v0.3.1`), with a changelog section that says `v0.3.0` was not released. Do not move or re-push the tag: whoever has fetched it keeps the old one, and a moved tag is exactly what signed tags exist to catch.
- **A runner or network failure** (a download timed out, a job never started). Run the failed jobs again, as above.
- **The release job failed after the files were attested.** Run the failed job again: it takes the same files and their attestations. If a release was left half made, delete that release on GitHub (not the tag) first.

The workflow never creates, moves or deletes a tag, and never runs for a branch push.
