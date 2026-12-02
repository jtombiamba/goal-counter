# Deployment

The app is a static PWA. The image is built and pushed to GHCR by GitHub Actions
on every push to `main` (see `.github/workflows/build-push.yml`). Deployment to
Kubernetes is done with the Helm chart in `deploy/helm/goal-counter/`.

## 1. Build & push the image

Automatic: the CI workflow runs on `git push` to `main` and pushes
`ghcr.io/jtombiamba/goal-counter:latest` and `ghcr.io/jtombiamba/goal-counter:sha-<commit>`.

To build and push manually:

```bash
docker build -t ghcr.io/jtombiamba/goal-counter:latest .
docker login ghcr.io -u jtombiamba   # PAT with write:packages
docker push ghcr.io/jtombiamba/goal-counter:latest
```

### Pulling the image from the cluster

GHCR packages are **private by default**. Either:

- make the package public: GitHub → Packages → goal-counter → Package settings →
  Danger Zone → *Change visibility* → public; **or**
- keep it private and give the cluster a pull secret:

```bash
kubectl create secret docker-registry ghcr-pull-secret \
  --docker-server=ghcr.io \
  --docker-username=jtombiamba \
  --docker-password=<PAT with read:packages>
```

then set in `values.yaml`:

```yaml
imagePullSecrets:
  - name: ghcr-pull-secret
```

## 2. Install / upgrade the Helm chart

```bash
helm install goal-counter ./deploy/helm/goal-counter
# or upgrade after changing values/image:
helm upgrade goal-counter ./deploy/helm/goal-counter
```

Key values (see `values.yaml`):

| Value | Default | Notes |
|---|---|---|
| `image.repository` | `ghcr.io/jtombiamba/goal-counter` | |
| `image.tag` | `latest` | or `sha-<commit>` for immutable pinning |
| `service.type` | `NodePort` | |
| `service.nodePort` | `30080` | fixed port for the host cloudflared |
| `imagePullSecrets` | `[]` | set to `ghcr-pull-secret` if the package is private |

## 3. Expose via cloudflared (host-side)

cloudflared runs on the machine hosting the cluster (not inside the cluster). It
reaches the app through the NodePort.

```bash
cloudflared tunnel login                              # once per machine (browser auth)
cloudflared tunnel create goal-counter                # prints a tunnel ID, writes credentials
cloudflared tunnel route dns goal-counter goal-counter.example.com
```

Then edit `deploy/cloudflared/config.yml` (fill in the tunnel id + hostname) and run:

```bash
cloudflared tunnel --config config.yml run goal-counter
```

The public `https://goal-counter.example.com` URL is what you share.

## Important: COOP/COEP headers

The app's offline storage (OPFS) and Screen Wake Lock require cross-origin
isolation, so nginx **must** send:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

These are already set in `deploy/nginx.conf`. Do not strip them (e.g. via a
reverse proxy) or the app will silently lose persistence and wake lock.

## NodePort reachability by cluster type

- **k3s / microk8s**: `http://localhost:30080` works on the node.
- **minikube**: use `http://<minikube-ip>:30080` (find it via `minikube ip`).
- **kind**: NodePort is not directly exposed on the host — you must add a port
  mapping (`extraPortMappings`) to your kind config, or use an Ingress controller.
