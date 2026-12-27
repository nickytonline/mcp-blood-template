#!/bin/sh
# Install the same release and compiled standard library in CI and Docker.
set -eu
version=0.0.25
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) host=linux-x86_64; digest=0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 ;;
  Linux-aarch64) host=linux-arm64; digest=68a0dd09f4386ee8a39c4120857e015fc94afa1830ca98341bb7a0fb294b2249 ;;
  Darwin-arm64) host=macos-arm64; digest=d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566 ;;
  *) echo "No pinned archive for this platform" >&2; exit 1 ;;
esac
dest=${1:?Pass a new installation directory}
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
curl -fLsS --retry 3 "https://github.com/anomalyco/blood/releases/download/v$version/blood-$version-$host.tar.gz" -o "$archive"
if command -v sha256sum >/dev/null; then
  echo "$digest  $archive" | sha256sum -c -
else
  echo "$digest  $archive" | shasum -a 256 -c -
fi
mkdir "$dest"
tar -xzf "$archive" -C "$dest"
"$dest/blood" --version
