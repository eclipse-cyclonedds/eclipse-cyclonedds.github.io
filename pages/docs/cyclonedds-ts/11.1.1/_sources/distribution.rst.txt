Distribution
============

.. index:: npm, platform packages

Install ``@eclipse-cyclonedds/cyclonedds`` with optional dependencies enabled. npm selects
one native companion for the Node.js process architecture. Each companion
includes the Node-API addon, core and IDL libraries, compiler and generator.
All packages must have the same version. Both package kinds ship the binding
license and notice. Native companions also carry the Cyclone DDS license
and notices from the matching core source and the license for the
Node-API C++ headers used in the addon.

.. list-table::
   :header-rows: 1

   * - Target
     - Companion
   * - macOS ARM64
     - ``@eclipse-cyclonedds/darwin-arm64``
   * - macOS x64
     - ``@eclipse-cyclonedds/darwin-x64``
   * - Linux ARM64 with glibc
     - ``@eclipse-cyclonedds/linux-arm64-gnu``
   * - Linux x64 with glibc
     - ``@eclipse-cyclonedds/linux-x64-gnu``

   * - Linux ARM64 with musl
     - ``@eclipse-cyclonedds/linux-arm64-musl``
   * - Linux x64 with musl
     - ``@eclipse-cyclonedds/linux-x64-musl``
   * - Windows ARM64
     - ``@eclipse-cyclonedds/win32-arm64``
   * - Windows x64
     - ``@eclipse-cyclonedds/win32-x64``

The macOS deployment target is 13. The glibc builds use Debian Bookworm
(glibc 2.36). Alpine builds use musl. Use npm 10 or later to select the
matching Linux package. Windows bundles the Cyclone DLLs in the same
directory as the addon and compiler. The release build
disables DDS Security and TLS. For a different configuration, build the
core and binding from source. Install dependencies on the destination
machine when deploying across architectures.

Test a candidate
----------------

Download the ``npm-release`` artifact, unpack it and verify its archives.
On macOS ARM64 use the following commands in the unpacked directory.
Replace the companion filename for other targets.

.. code-block:: console

   $ shasum -a 256 -c SHA256SUMS
   $ npm install ./eclipse-cyclonedds-cyclonedds-11.1.1.tgz ./eclipse-cyclonedds-darwin-arm64-11.1.1.tgz

The workflow builds on Node.js 22. Its compatibility matrix installs the same
archives on Node.js 20, 22 and 24. To repeat the isolated compiler, runtime
and notification tests after switching Node.js versions, run
``npm run test:package -- --reuse build/packages`` from the repository root.
The directory must contain the main archive and the companion for that runtime.

Validate an assembled release candidate
---------------------------------------

Check out the source revision used to build the candidate. Unpack the
``npm-release`` artifact into an empty directory. From the checkout, run
the following commands with Node.js 24.

.. code-block:: console

   $ npm ci --include=dev --omit=optional --ignore-scripts
   $ npm run release:candidate -- --directory build/packages --seconds 120

The validator checks shared versions, all nine archives against the
original checksum manifest, package metadata and release notes. It then
installs the local platform pair in a temporary project. The installed
package must pass the delivery smoke test, match the reviewed API and
compile a strict TypeScript consumer using freshly generated IDL types.
The final step runs the :doc:`soak test </testing>` against that installation
with a 30-second allowance for startup and shutdown. An incomplete
artifact fails validation. Use ``npm run test:package -- --reuse build/packages
--soak-seconds 30`` for a local pair without the full archive checks.

The release workflow runs the candidate on Linux x64 after all platform
compatibility jobs. Branch and pull request runs use a 20-second check.
Manual and tag runs use one hour. Inspect the ``candidate-validation``
log artifact before approving publication. Validation never publishes a
prerelease or changes the shared numeric version.

Prepare archives
----------------

After :doc:`testing`, run these commands on each target. Linux needs
``patchelf``. macOS needs ``otool``, ``install_name_tool`` and ``codesign``.

.. code-block:: console

   $ npm run package:platform -- --artifacts build/native-artifacts-Release.json --core-source build/source
   $ npm run test:package

The smoke test packs the main and native modules into ``build/packages``,
installs via a temporary local registry and checks automatic companion
selection, IDL compilation and DDS delivery in a fresh project.

Collect one main archive and the eight companions in a clean directory.
Run ``npm run release:check -- /path/to/archives`` to validate the file set,
versions, dependencies and contents and write ``SHA256SUMS``. The release
workflow saves these files and ``RELEASE_NOTES.md`` as the
``npm-release`` artifact.

Prepare a release
-----------------

Use the exact numeric Cyclone DDS core release in place of ``X.Y.Z``.
Run from the repository root with Git history and tags available.

.. code-block:: console

   $ npm run release:version -- X.Y.Z
   $ npm run release:version -- --check
   $ npm run release:notes --silent

Review and commit the synchronized package manifests, lockfiles and
documentation. The version command creates no commit or tag. CI checks
for drift before building the matrix. Release notes include non-merge
commits since the previous reachable numeric release tag. The first
release includes the full non-merge history.

Configure trusted publishing
-----------------------------

Pushing a release tag publishes the packages. The npm organization
``eclipse-cyclonedds`` owns the eight native companions. Keep the GitHub
repository public for provenance. If the project moves, update
``repository.url`` in ``package.json`` before building the archives.

npm trusted publishers can only be configured for packages that already
exist, so the first release authenticates with a token:

#. Create a granular npm access token that can read and write packages
   and bypasses two-factor authentication. Store it as the secret
   ``NPM_TOKEN`` in a GitHub deployment environment named ``npm``.
#. Push the first release tag. The job creates all nine packages.
#. Configure an `npm trusted publisher <https://docs.npmjs.com/trusted-publishers/>`_
   for the main package and each native companion. Use the exact GitHub
   owner and repository from ``package.json``, workflow filename
   ``release.yml`` and environment ``npm``.
#. Delete the ``NPM_TOKEN`` secret and revoke the token. Later releases
   use only trusted publishing.

Protect release tags and restrict the ``npm`` environment to them. Add
required reviewers to approve each publication.

The publishing job uses GitHub-hosted Linux, Node.js 24 and npm 11.5.1 or
later. It requests a short-lived OIDC credential and explicitly enables
provenance, with or without the token.

Publish and recover
-------------------

Push a protected ``X.Y.Z`` or ``vX.Y.Z`` tag pointing to the reviewed
version commit. The core tag must be ``X.Y.Z``. Branch builds, pull
requests and manual runs only produce test artifacts. After the test
matrix succeeds, review the artifact before approving the ``npm``
deployment.

The job checks the downloaded checksums and package contents, then
publishes the eight public native companions before the main package.
A separate job creates the GitHub Release and attaches all nine archives
and ``SHA256SUMS``. Check the provenance links on the npm package pages.

If publication stops midway, rerun the failed jobs in the original run
to reuse the same bytes. An existing version is skipped only if the
registry reports matching SHA-512 integrity and provenance. Conflicting
versions or a newer ``latest`` stop publication. Investigate discrepancies
before proceeding. If only GitHub Release creation fails, check for a
partial draft and retry that job independently.
