import { LayerBuilder } from "../components/LayerBuilder";
import { Code, Ext } from "../components/bits";

const SPEC = "https://github.com/opencontainers/image-spec/blob/v1.1.1";
const DIST = "https://github.com/opencontainers/distribution-spec/blob/main/spec.md";

export function Images() {
  return (
    <>
      <p>
        <code>docker build</code>, <code>push</code> and <code>pull</code> move the same few objects
        around. Once you know the objects, you can predict each command.
      </p>

      <h3 id="images-format">What an image is</h3>
      <p>
        An OCI image is a set of blobs, each named by the SHA-256 digest of its exact bytes (
        <Ext href={`${SPEC}/descriptor.md`}>descriptors</Ext>). These are the real ones behind{" "}
        <code>nginx:1.27</code>, shortened. The tag points to an{" "}
        <Ext href={`${SPEC}/image-index.md`}>index</Ext>, with one entry per platform:
      </p>
      <Code label="index, shortened">{`GET /v2/library/nginx/manifests/1.27
Docker-Content-Digest: sha256:6784fb0834aa7dbbe12e3d7471e69c290df3e6ba810dc38b34ae33d3c1c05f7d
{
  "mediaType": "application/vnd.oci.image.index.v1+json",
  "manifests": [
    { "digest": "sha256:fafd5f55296511cd0f1c991efa0cb85f323449bf643f3b6d760c6542f020d6e5",
      "platform": { "architecture": "amd64", "os": "linux" } },
    { "digest": "sha256:e6017bb25206…", "platform": { "architecture": "arm64", "os": "linux", "variant": "v8" } },
    …  16 entries: 8 platforms, and an attestation manifest for each
  ]
}`}</Code>
      <p>
        An attestation manifest holds the build's provenance and SBOM, not a runnable image. Its
        platform is <code>unknown/unknown</code>, so no client picks it to run.
      </p>
      <p>
        The client picks the entry for its own platform. That{" "}
        <Ext href={`${SPEC}/manifest.md`}>manifest</Ext> lists one config and the layers, bottom
        first:
      </p>
      <Code label="manifest for linux/amd64, shortened">{`{
  "mediaType": "application/vnd.oci.image.manifest.v1+json",
  "config": { "digest": "sha256:1e5f3c5b981a…", "size": 8584 },
  "layers": [
    { "mediaType": "application/vnd.oci.image.layer.v1.tar+gzip", "digest": "sha256:dad67da3f26b…", "size": 28230129 },
    { "mediaType": "application/vnd.oci.image.layer.v1.tar+gzip", "digest": "sha256:3b00567da964…", "size": 44151007 },
    { "digest": "sha256:56b81cfa547d…", "size": 628 },
    { "digest": "sha256:1bc5dc8b475d…", "size": 956 },
    { "digest": "sha256:979e6233a40a…", "size": 405 },
    { "digest": "sha256:d2a7ba8dbfee…", "size": 1211 },
    { "digest": "sha256:32e44235e1d5…", "size": 1399 }
  ],
  "annotations": { "org.opencontainers.image.version": "1.27.5", … }
}`}</Code>
      <p>
        Each layer is a gzipped tar of the files that one build step added, changed or deleted. The
        first is Debian, the second is the nginx packages, and the five small ones are scripts. The{" "}
        <Ext href={`${SPEC}/config.md`}>config</Ext> holds everything that is not a file:
      </p>
      <Code label="config, shortened">{`{
  "architecture": "amd64",
  "os": "linux",
  "config": {
    "Env": ["PATH=/usr/local/sbin:…", "NGINX_VERSION=1.27.5", …],
    "Entrypoint": ["/docker-entrypoint.sh"],
    "Cmd": ["nginx", "-g", "daemon off;"],
    "ExposedPorts": { "80/tcp": {} },
    "StopSignal": "SIGQUIT"
  },
  "rootfs": {
    "type": "layers",
    "diff_ids": ["sha256:7fb72a7d1a8e…", "sha256:626ab8a5d57b…", …  7 in all]
  },
  "history": [ …  17 entries, 7 of them made a layer ]
}`}</Code>
      <p>
        A layer has two digests. The manifest names the compressed blob, which is what moves over
        the network. The config's <code>diff_ids</code> name the uncompressed tar, which is what
        ends up on disk. Because every reference is a digest of the bytes below it, the index digest
        fixes the whole image: change one byte in one layer and that layer's digest changes, and so
        do the config, manifest and index that reference it. The other layers keep their digests.
      </p>
      <p>
        A tag is different. It is a name in a repository that points to one manifest or index, and
        anyone with push access can move it. <code>nginx:1.27</code> moved to each 1.27.x release as
        it came out (<Ext href="https://hub.docker.com/_/nginx">Docker Hub</Ext>). To get exactly
        one image, pull by digest: <code>nginx@sha256:6784fb0834aa…</code>.
      </p>

      <h3 id="images-build">What a build does</h3>
      <p>
        <Ext href="https://github.com/moby/buildkit">BuildKit</Ext>, the builder inside dockerd,
        turns the Dockerfile into a graph of operations. For <code>RUN</code>, it starts a container
        on a snapshot of the previous step, runs the command in it with runc, and keeps the changed
        files as a new snapshot. That change, packed as a tar, is the layer. <code>COPY</code> and{" "}
        <code>ADD</code> also make layers. <code>ENV</code>, <code>LABEL</code>, <code>EXPOSE</code>
        , <code>CMD</code>, <code>ENTRYPOINT</code>, <code>USER</code> and <code>WORKDIR</code> only
        change the config (WORKDIR also creates a missing directory). That is why nginx's 17 history
        entries produced 7 layers.
      </p>
      <p>
        Before it runs a step, BuildKit computes the step's cache key and looks for it in the cache
        (<Ext href="https://docs.docker.com/build/cache/invalidation/">Docker docs</Ext>):
      </p>
      <ul>
        <li>
          For <code>RUN</code>, the key covers the command text, the environment, user and working
          directory it runs with, and the key of the step before it. BuildKit does not look at what
          the command would change: <code>RUN apt-get update</code> stays cached for months.
        </li>
        <li>
          For <code>COPY</code> and <code>ADD</code>, the key also covers a checksum of the copied
          files' contents and metadata, without the modification time. Touching a file does not
          break the cache; changing one byte does.
        </li>
        <li>
          Since each key includes the key before it, a miss makes every later step miss too. Put
          what changes often, such as your source code, near the end.
        </li>
      </ul>
      <p>
        <code>LABEL</code>, <code>EXPOSE</code>, <code>CMD</code> and <code>ENTRYPOINT</code> only
        change the image config. They are not operations in the graph and change no key, so editing
        one re-runs nothing. <code>ENV</code>, <code>ARG</code>, <code>USER</code> and{" "}
        <code>WORKDIR</code> also change only the config, but every later <code>RUN</code> runs with
        them, so changing one invalidates every <code>RUN</code> after it, and every step after that{" "}
        <code>RUN</code> misses too. A <code>COPY</code> between the changed instruction and the
        next <code>RUN</code> stays cached unless <code>WORKDIR</code> changed its relative
        destination. Try it below. The registry already has <code>myorg/site:1.4</code> from one
        earlier build and push.
      </p>
      <LayerBuilder />

      <h3 id="images-push-pull">What push and pull move</h3>
      <p>
        Both talk HTTP to the registry, as the <Ext href={DIST}>OCI distribution spec</Ext> defines.
        A push works bottom-up:
      </p>
      <ol>
        <li>
          For each blob, <code>HEAD /v2/myorg/site/blobs/&lt;digest&gt;</code>. If the registry has
          it, nothing is sent: <code>Layer already exists</code>.
        </li>
        <li>
          If the blob is in another repository on the same registry,{" "}
          <code>
            POST /v2/myorg/site/blobs/uploads/?mount=&lt;digest&gt;&amp;from=library/nginx
          </code>{" "}
          links it without sending it: <code>Mounted from library/nginx</code>.
        </li>
        <li>Otherwise the blob is uploaded.</li>
        <li>
          Finally, <code>PUT /v2/myorg/site/manifests/1.4</code> moves the tag to the new manifest.
        </li>
      </ol>
      <p>
        A pull works top-down. <code>GET /v2/myorg/site/manifests/1.4</code> returns the index or
        manifest, then the client fetches the config and only the layers it does not have yet. Two
        images built on the same base share those layers' digests, so the second pull downloads only
        its own layers, and the shared ones are stored once.
      </p>
      <p>
        After someone pushes a new build as <code>:1.4</code>, a server that deploys{" "}
        <code>myorg/site:1.4</code> gets the new image on its next pull. A server that deploys{" "}
        <code>myorg/site@sha256:…</code> keeps getting exactly the old one. When that next pull
        happens depends on the client: <code>docker run</code> pulls only if the image is missing
        locally, unless you pass <code>--pull always</code> (
        <Ext href="https://docs.docker.com/reference/cli/docker/container/run/">
          docker run reference
        </Ext>
        ). Kubernetes pulls on every container start only with <code>imagePullPolicy: Always</code>,
        the default for <code>:latest</code> or no tag, and otherwise only when the node lacks the
        image (
        <Ext href="https://kubernetes.io/docs/concepts/containers/images/#image-pull-policy">
          image pull policy
        </Ext>
        ).
      </p>

      <h3 id="images-rootfs">From layers to the container's /</h3>
      <p>
        containerd keeps each compressed blob in its content store and unpacks each layer into a
        snapshot, a directory under{" "}
        <code>/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/</code> (
        <Ext href="https://github.com/containerd/containerd/blob/v2.4.3/docs/snapshotters/README.md">
          snapshotters
        </Ext>
        ). A snapshot is keyed by the chain of layers below it, so two images with the same base
        share the base's snapshots. To start a container, containerd adds one empty, writable
        snapshot on top and returns an overlay mount: the layer snapshots as <code>lowerdir</code>,
        the new one as <code>upperdir</code>. That is the mount from{" "}
        <a href="#kernel-rootfs">the root file system section</a>. Podman does the same with its own
        storage library under <code>/var/lib/containers/storage</code>, or{" "}
        <code>~/.local/share/containers/storage</code> when rootless.
      </p>
    </>
  );
}
