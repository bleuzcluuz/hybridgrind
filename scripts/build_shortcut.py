#!/usr/bin/env python3
"""
Generate an Apple Shortcut binary plist named 'unsigned.shortcut'
titled 'Refresh & Update GR!ND' with the specified action sequence.
"""

import plistlib
import uuid
from datetime import datetime


def generate_uuid():
    """Generate a UUID string in the format used by Shortcuts."""
    return str(uuid.uuid4()).upper()


def create_shortcut():
    """Create the shortcut dictionary structure."""
    now = datetime.now().isoformat()
    
    # Action 1: Connect VPN 'LocalDevVPN'
    action_vpn = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.vpn.set",
        "WFWorkflowActionParameters": {
            "VPNConfigurationName": "LocalDevVPN",
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 2: Wait 3 seconds
    action_wait3 = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.delay",
        "WFWorkflowActionParameters": {
            "WFDelayUnit": "Seconds",
            "WFDelayAmount": 3,
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 3: SideStore 'Refresh All Apps' intent
    action_sidestore_refresh = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.appintent.run",
        "WFWorkflowActionParameters": {
            "WFAppIntentIdentifier": "dev.sidestore.SideStore.refreshAllApps",
            "WFAppIntentParameterValues": {},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 4: Wait 10 seconds
    action_wait10 = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.delay",
        "WFWorkflowActionParameters": {
            "WFDelayUnit": "Seconds",
            "WFDelayAmount": 10,
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 5: Get Contents of URL
    action_get_url = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
        "WFWorkflowActionParameters": {
            "WFDownloadURLURL": "https://raw.githubusercontent.com/bleuzcluuz/hybridgrind-feed/main/source.json",
            "WFDownloadURLRequestMethod": "GET",
            "WFDownloadURLShowMore": False,
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 6a: Get Dictionary Value for 'apps'
    action_get_apps = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value",
        "WFWorkflowActionParameters": {
            "WFDictionaryKey": "apps",
            "WFDictionary": {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 6b: Get Item from List (First Item)
    action_get_first = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.list.item",
        "WFWorkflowActionParameters": {
            "WFListItemIndex": 1,
            "WFList": {"WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 6c: Store in variable LatestApp
    action_set_latest = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.setvariable",
        "WFWorkflowActionParameters": {
            "WFVariableName": "LatestApp",
            "WFVariableValue": {"WFWorkflowActionIdentifier": "is.workflow.actions.list.item"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 7a: Get Dictionary Value for 'version' from LatestApp -> RemoteVersion
    action_get_version = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value",
        "WFWorkflowActionParameters": {
            "WFDictionaryKey": "version",
            "WFDictionary": {"WFWorkflowActionIdentifier": "is.workflow.actions.variable", "WFVariableName": "LatestApp"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    action_set_remote_version = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.setvariable",
        "WFWorkflowActionParameters": {
            "WFVariableName": "RemoteVersion",
            "WFVariableValue": {"WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 7b: Get Dictionary Value for 'downloadURL' from LatestApp -> RemoteURL
    action_get_download_url = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value",
        "WFWorkflowActionParameters": {
            "WFDictionaryKey": "downloadURL",
            "WFDictionary": {"WFWorkflowActionIdentifier": "is.workflow.actions.variable", "WFVariableName": "LatestApp"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    action_set_remote_url = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.setvariable",
        "WFWorkflowActionParameters": {
            "WFVariableName": "RemoteURL",
            "WFVariableValue": {"WFWorkflowActionIdentifier": "is.workflow.actions.dictionary.value"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 8: Get File from Shortcuts folder at 'grind_last_version.txt' -> LocalVersion
    action_get_local_version = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.documentpicker.open",
        "WFWorkflowActionParameters": {
            "WFDocumentPickerPath": "grind_last_version.txt",
            "WFDocumentPickerErrorIfNotFound": False,
            "WFDocumentPickerDocumentType": "public.plain-text",
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    action_set_local_version = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.setvariable",
        "WFWorkflowActionParameters": {
            "WFVariableName": "LocalVersion",
            "WFVariableValue": {"WFWorkflowActionIdentifier": "is.workflow.actions.documentpicker.open"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 9a: Convert RemoteVersion to Text
    action_remote_version_text = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
        "WFWorkflowActionParameters": {
            "WFGetTextInput": {"WFWorkflowActionIdentifier": "is.workflow.actions.variable", "WFVariableName": "RemoteVersion"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 9b: Convert LocalVersion to Text
    action_local_version_text = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
        "WFWorkflowActionParameters": {
            "WFGetTextInput": {"WFWorkflowActionIdentifier": "is.workflow.actions.variable", "WFVariableName": "LocalVersion"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Action 10: If RemoteVersion Text != LocalVersion Text
    # This is a complex conditional block
    # We'll create the If action with the condition and the actions inside
    
    # Sub-action: Save RemoteVersion Text to grind_last_version.txt
    action_save_version = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.documentpicker.save",
        "WFWorkflowActionParameters": {
            "WFDocumentPickerPath": "grind_last_version.txt",
            "WFDocumentPickerOverwrite": True,
            "WFDocumentPickerFileContent": {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Sub-action: URL Encode RemoteURL
    action_url_encode = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.urlencode",
        "WFWorkflowActionParameters": {
            "WFURLEncodeInput": {"WFWorkflowActionIdentifier": "is.workflow.actions.variable", "WFVariableName": "RemoteURL"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Sub-action: Build URL object (sidestore://install?url=...)
    action_build_url = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.url",
        "WFWorkflowActionParameters": {
            "WFURLText": "sidestore://install?url=",
            "WFURLVariable": {"WFWorkflowActionIdentifier": "is.workflow.actions.urlencode"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Sub-action: Open URLs
    action_open_url = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.openurl",
        "WFWorkflowActionParameters": {
            "WFOpenURLURL": {"WFWorkflowActionIdentifier": "is.workflow.actions.url"},
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # The If action
    action_if = {
        "WFWorkflowActionIdentifier": "is.workflow.actions.conditional",
        "WFWorkflowActionParameters": {
            "WFConditionalCondition": 5,  # Not Equal
            "WFConditionalOperand1": {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext"},
            "WFConditionalOperand2": {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext"},
            "WFConditionalActions": [
                action_save_version,
                action_url_encode,
                action_build_url,
                action_open_url,
            ],
        },
        "WFWorkflowActionUUID": generate_uuid(),
    }
    
    # Build the complete action list in order
    actions = [
        action_vpn,
        action_wait3,
        action_sidestore_refresh,
        action_wait10,
        action_get_url,
        action_get_apps,
        action_get_first,
        action_set_latest,
        action_get_version,
        action_set_remote_version,
        action_get_download_url,
        action_set_remote_url,
        action_get_local_version,
        action_set_local_version,
        action_remote_version_text,
        action_local_version_text,
        action_if,
    ]
    
    # Create the main shortcut dictionary
    shortcut = {
        "WFWorkflowActions": actions,
        "WFWorkflowClientRelease": "16.0",
        "WFWorkflowClientVersion": "1600",
        "WFWorkflowDescription": "",
        "WFWorkflowIcon": {
            "WFWorkflowIconStartColor": 4291615983,
            "WFWorkflowIconGlyphNumber": 62656,
        },
        "WFWorkflowImportQuestions": [],
        "WFWorkflowInputContentItemClasses": [],
        "WFWorkflowName": "Refresh & Update GR!ND",
        "WFWorkflowOutputContentItemClasses": [],
        "WFWorkflowTypes": ["NCWidget", "WatchKit"],
        "WFWorkflowMinimumClientVersion": 1400,
        "WFWorkflowMinimumClientVersionString": "14.0",
        "WFWorkflowActionsMetaData": {},
        "WFWorkflowCreatedDate": now,
        "WFWorkflowModifiedDate": now,
    }
    
    return shortcut


def main():
    shortcut = create_shortcut()
    
    with open("unsigned.shortcut", "wb") as f:
        plistlib.dump(shortcut, f, fmt=plistlib.FMT_BINARY)
    
    print("Generated unsigned.shortcut successfully!")


if __name__ == "__main__":
    main()