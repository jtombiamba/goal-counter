{{- define "goal-counter.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "goal-counter.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "goal-counter.labels" -}}
helm.sh/chart: {{ include "goal-counter.name" . }}-{{ .Chart.Version | replace "+" "_" }}
{{ include "goal-counter.selectorLabels" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{- define "goal-counter.selectorLabels" -}}
app.kubernetes.io/name: {{ include "goal-counter.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}
