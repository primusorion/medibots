# MediFlow RCM - Kubernetes Deploy Script
# Prerequisites: kubectl, Docker, a running cluster (minikube / k3s / EKS / GKE / AKS)
#
# Usage:
#   .\deploy.ps1                    # build images + apply all k8s manifests
#   .\deploy.ps1 -Build             # rebuild images only
#   .\deploy.ps1 -Apply             # kubectl apply only (skip build)
#   .\deploy.ps1 -Teardown          # delete all mediflow resources
#   .\deploy.ps1 -Status            # show pods / services / hpa

param(
    [switch]$Build,
    [switch]$Apply,
    [switch]$Teardown,
    [switch]$Status
)

$ROOT       = $PSScriptRoot
$NAMESPACE  = "mediflow"
$BACKEND_IMG  = "healthcare-rcm-backend:latest"
$FRONTEND_IMG = "healthcare-rcm-frontend:prod"

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Step([string]$msg) { Write-Host "`n[$msg]" -ForegroundColor Cyan }
function Write-Ok([string]$msg)   { Write-Host "  ✓ $msg" -ForegroundColor Green }
function Write-Err([string]$msg)  { Write-Host "  ✗ $msg" -ForegroundColor Red }

# ── Teardown ──────────────────────────────────────────────────────────────────
if ($Teardown) {
    Write-Step "Tearing down mediflow namespace"
    kubectl delete namespace $NAMESPACE --ignore-not-found
    Write-Ok "Done"
    exit 0
}

# ── Status ────────────────────────────────────────────────────────────────────
if ($Status) {
    Write-Step "Pods"
    kubectl get pods -n $NAMESPACE -o wide
    Write-Step "Services"
    kubectl get svc -n $NAMESPACE
    Write-Step "HPA"
    kubectl get hpa -n $NAMESPACE
    Write-Step "Ingress"
    kubectl get ingress -n $NAMESPACE
    exit 0
}

$doBuild = $Build -or (-not $Apply)
$doApply = $Apply -or (-not $Build)

# ── Build images ──────────────────────────────────────────────────────────────
if ($doBuild) {
    Write-Step "Building backend image"
    docker build -t $BACKEND_IMG "$ROOT\backend"
    if ($LASTEXITCODE -ne 0) { Write-Err "Backend build failed"; exit 1 }
    Write-Ok $BACKEND_IMG

    Write-Step "Building frontend (production) image"
    docker build -f "$ROOT\frontend\Dockerfile.prod" -t $FRONTEND_IMG "$ROOT\frontend"
    if ($LASTEXITCODE -ne 0) { Write-Err "Frontend build failed"; exit 1 }
    Write-Ok $FRONTEND_IMG

    # If using minikube, load images into its Docker daemon
    $minikube = Get-Command minikube -ErrorAction SilentlyContinue
    if ($minikube) {
        Write-Step "Loading images into minikube"
        minikube image load $BACKEND_IMG
        minikube image load $FRONTEND_IMG
        Write-Ok "Images loaded into minikube"
    }
}

# ── Apply manifests ───────────────────────────────────────────────────────────
if ($doApply) {
    Write-Step "Applying k8s manifests"
    kubectl apply -k "$ROOT\k8s"
    if ($LASTEXITCODE -ne 0) { Write-Err "kubectl apply failed"; exit 1 }
    Write-Ok "Manifests applied"

    Write-Step "Waiting for rollout"
    kubectl rollout status deployment/mediflow-backend  -n $NAMESPACE --timeout=90s
    kubectl rollout status deployment/mediflow-frontend -n $NAMESPACE --timeout=60s

    Write-Host ""
    Write-Ok "Deployment complete"
    kubectl get pods -n $NAMESPACE
    Write-Host ""
    Write-Host "  App       -> http://mediflow.local  (add to /etc/hosts if local)" -ForegroundColor White
    Write-Host "  API docs  -> http://mediflow.local/docs"                          -ForegroundColor White
    Write-Host "  Run: .\deploy.ps1 -Status  to monitor"                           -ForegroundColor DarkGray
}
