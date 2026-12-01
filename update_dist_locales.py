import json
import os

locales = ['ar', 'arz', 'bs', 'de', 'dum', 'es', 'es-419', 'fr', 'nl', 'pt', 'pt-BR', 'sl']

replacements = {
    'About Free Grind': 'About GR!ND',
    'Download and install the latest version of Free Grind.': 'Download and install the latest version of GR!ND.',
    'Uses Free Grind': 'Uses GR!ND',
    'Free Grind is a privacy-first, community-built client.': 'GR!ND is a privacy-first, community-built client.',
    'the name under it always stays "Free Grind"': 'the name under it always stays "GR!ND"',
    '"preview_input": "Free Grind"': '"preview_input": "GR!ND"',
    'FreeGrind user discovery': 'GR!ND user discovery',
    'find other FreeGrind users': 'find other GR!ND users',
    'Free Grind automatically matches': 'GR!ND automatically matches'
}

for locale in locales:
    filepath = f'C:\\Users\\Bleu\\projects\\freegrind-ios\\hybrid-app\\dist\\locales\\{locale}\\translation.json'
    if os.path.exists(filepath):
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        original = content
        for old, new in replacements.items():
            content = content.replace(old, new)
        
        if content != original:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(content)
            print(f'Updated dist/{locale}')
        else:
            print(f'No changes for dist/{locale}')