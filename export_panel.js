import { generateMap } from './generate_map.js';
import { hasExportArea } from './export_area.js';
import { getExportConfig, getLayerVisibility, setLayerVisibility, setState, subscribe } from './state_manager.js';
import { t } from './i18n.js';

function updateDownloadSummary() {
    const config = getExportConfig();
    const formats = { png: 'PNG', jpg: 'JPEG', tif: 'GeoTIFF' };
    const imageOptions = document.getElementById('image-options');
    const generateButton = document.getElementById('export-generate-map-btn');
    const summary = document.getElementById('download-summary');

    imageOptions.disabled = !config.includeImage;
    generateButton.disabled = !config.includeImage && !config.includeProject;

    if (config.includeProject) {
        const contents = [t('downloadMapperProject')];
        if (config.includeImage) {
            contents.push(t('formattedImage', { format: formats[config.imageFormat] }));
            if (config.includeWorldfile) contents.push(t('imageWorldFile'));
        }
        summary.textContent = t('downloadZip', { contents: contents.join(', ') });
    } else if (config.includeImage) {
        summary.textContent = config.includeWorldfile
            ? t('zipImageWorldFile', { format: formats[config.imageFormat] })
            : t('imageOnly', { format: formats[config.imageFormat] });
    } else {
        summary.textContent = t('selectExportOption');
    }
}

function showExportPanel() {
    if (!hasExportArea()) {
        alert(t('selectExportArea'));
        return;
    }

    setState('export.osm_interface', 'pbf');
    const config = getExportConfig();

    // Populate form fields with current config values
    document.getElementById('export-image').checked = config.includeImage;
    document.getElementById('export-project').checked = config.includeProject;
    document.getElementById('export-worldfile').checked = config.includeWorldfile;
    document.getElementById('osm-interface').value = config.osm_interface;
    document.querySelectorAll('input[name="image-format"]').forEach(input => {
        input.checked = input.value === config.imageFormat;
    });
    document.getElementById('contour-interval').value = config.contourInterval;
    document.getElementById('exportTopo10').checked = getLayerVisibility('topo10Visible');
    document.getElementById('exportTilltrades').checked = getLayerVisibility('tilltradesforbud');
    document.getElementById('exportPlannedLogging').checked = getLayerVisibility('plannedLoggingVisible');

    updateDownloadSummary();
    document.getElementById('export-panel').style.display = 'block';
}

function hideExportPanel() {
    document.getElementById('export-panel').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', function() {
    document.addEventListener('app-language-change', updateDownloadSummary);
    document.getElementById('generate-map-btn').addEventListener('click', showExportPanel);
    document.getElementById('export-cancel-btn').addEventListener('click', hideExportPanel);
    document.getElementById('export-generate-map-btn').addEventListener('click', function(event) {
        hideExportPanel();
        generateMap();
    });

    // Checkbox to state mappings
    const checkboxStateMapping = {
        'exportTopo10': 'topo10Visible',
        'exportTilltrades': 'tilltradesforbud',
        'exportPlannedLogging': 'plannedLoggingVisible'
    };

    // Setup change listeners for all checkboxes
    Object.keys(checkboxStateMapping).forEach(checkboxId => {
        const checkbox = document.getElementById(checkboxId);
        const stateKey = checkboxStateMapping[checkboxId];
        
        if (checkbox) {
            checkbox.addEventListener('change', function(event) {
                setLayerVisibility(stateKey, event.target.checked);
            });
        }
    });

    const osmDataSourceSelect = document.getElementById('osm-interface');
    const osmWarningDialog = document.getElementById('osm-warning-dialog');
    document.getElementById('osm-warning-cancel').addEventListener('click', function() {
        osmWarningDialog.close('cancel');
    });
    document.getElementById('osm-warning-continue').addEventListener('click', function() {
        osmWarningDialog.close('continue');
    });
    osmWarningDialog.addEventListener('close', function() {
        if (osmWarningDialog.returnValue === 'continue') {
            setState('export.osm_interface', 'overpass');
        } else {
            osmDataSourceSelect.value = getExportConfig().osm_interface;
        }
    });
    osmDataSourceSelect.addEventListener('change', function(event) {
        if (event.target.value === 'overpass') {
            osmWarningDialog.showModal();
        } else {
            setState('export.osm_interface', event.target.value);
        }
    });
    const exportOptionMapping = {
        'export-image': 'includeImage',
        'export-project': 'includeProject',
        'export-worldfile': 'includeWorldfile'
    };
    Object.keys(exportOptionMapping).forEach(id => {
        document.getElementById(id).addEventListener('change', function(event) {
            setState(`export.${exportOptionMapping[id]}`, event.target.checked);
            updateDownloadSummary();
        });
    });
    document.querySelectorAll('input[name="image-format"]').forEach(input => {
        input.addEventListener('change', function(event) {
            setState('export.imageFormat', event.target.value);
            updateDownloadSummary();
        });
    });
    document.getElementById('contour-interval').addEventListener('change', function(event) {
        setState('export.contourInterval', event.target.value);
    });

    // Subscribe to all layer state changes to update checkboxes
    subscribe((state, path, value) => {
        // Find checkbox that corresponds to this layer path
        const checkboxId = Object.keys(checkboxStateMapping).find(
            id => 'layers.' + checkboxStateMapping[id] === path
        );
        
        if (checkboxId) {
            const checkbox = document.getElementById(checkboxId);
            if (checkbox) {
                checkbox.checked = value;
            }
        }
    }, 'layers');
});
