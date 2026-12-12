param(
  [Parameter(Mandatory = $true)]
  [string]$Title,

  [Parameter(Mandatory = $true)]
  [string]$Message,

  [Parameter(Mandatory = $false)]
  [string]$Url = ""
)

$ErrorActionPreference = "Stop"

[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

$escapedTitle = [System.Security.SecurityElement]::Escape($Title)
$escapedMessage = [System.Security.SecurityElement]::Escape($Message)

$launchAttr = ""
$actionsBlock = ""
if ($Url -and $Url.Trim().Length -gt 0) {
  $escapedUrl = [System.Security.SecurityElement]::Escape($Url.Trim())
  $launchAttr = " activationType=`"protocol`" launch=`"$escapedUrl`""
  $actionsBlock = @"
  <actions>
    <action content="Open in Concept Validator" activationType="protocol" arguments="$escapedUrl" />
  </actions>
"@
}

$toastXmlString = @"
<toast$launchAttr>
  <visual>
    <binding template="ToastGeneric">
      <text>$escapedTitle</text>
      <text>$escapedMessage</text>
    </binding>
  </visual>
$actionsBlock
</toast>
"@

$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml($toastXmlString)

$toast = New-Object Windows.UI.Notifications.ToastNotification $xml
$appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
$notifier.Show($toast)
