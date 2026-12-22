import { getExportArea, getDeclination } from './export_area.js';
import { getPaperSizeMeters, getSelectedScale, getExportConfig, getLayerVisibility } from './state_manager.js';
import { getBackendBaseUrl } from './server_settings.js';
import { t } from './i18n.js';

export function generateMap() {
    var paperSize = getPaperSizeMeters();
    var paperSizeMM = paperSize.map(function(size) { return size * 1000; });
    var scale = getSelectedScale();

    var rect3857 = getExportArea();
    var minX = Math.min(rect3857[0][0], rect3857[1][0], rect3857[2][0], rect3857[3][0]);
    var maxX = Math.max(rect3857[0][0], rect3857[1][0], rect3857[2][0], rect3857[3][0]);
    var minY = Math.min(rect3857[0][1], rect3857[1][1], rect3857[2][1], rect3857[3][1]);
    var maxY = Math.max(rect3857[0][1], rect3857[1][1], rect3857[2][1], rect3857[3][1]);
    var boundary = [minX, minY, maxX, maxY];

    var data = {
        boundary: boundary,
        paper_size: paperSizeMM,
        scale: scale,
        declination: getDeclination(),
    };

    const config = getExportConfig();
    if (!config.includeImage && !config.includeProject) {
        alert(t('selectExportOption'));
        return;
    }
    const loadingText = document.querySelector('#loading-indicator [data-i18n]');
    loadingText.dataset.i18n = config.osm_interface === 'overpass'
        ? 'generatingMapDirectOsm'
        : 'generatingMap';
    loadingText.textContent = t(loadingText.dataset.i18n);
    document.getElementById('loading-indicator').style.display = 'block';

    const isZip = config.includeProject || (config.includeImage && config.includeWorldfile);
    data.format = isZip ? 'zip' : config.imageFormat;
    data.include_project = config.includeProject;
    data.include_image = config.includeImage;
    data.image_format = config.includeImage ? config.imageFormat : null;
    data.include_worldfile = config.includeImage && config.includeWorldfile;
    data.contour_interval = config.contourInterval;
    data.osm_interface = config.osm_interface;
    data.topo10_path = getLayerVisibility('topo10Visible');
    data.tilltradesforbud = getLayerVisibility('tilltradesforbud');
    data.planned_logging = getLayerVisibility('plannedLoggingVisible');

    const backendBaseUrl = getBackendBaseUrl();
    fetch(`${backendBaseUrl}/api/generate_map`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })
    .then(response => {
        if (!response.ok) throw new Error(`Server returned ${response.status}.`);
        return response.json();
    })
    .then(data => {
        if (!data.download_url) {
            throw new Error('The server did not return all requested downloads.');
        }

        const link = document.createElement('a');
        link.href = `${backendBaseUrl}${data.download_url}`;
        link.download = '';
        document.body.appendChild(link);
        link.click();
        link.remove();
        document.getElementById('loading-indicator').style.display = 'none';
    })
    .catch(error => {
        document.getElementById('loading-indicator').style.display = 'none';
        alert(t('mapGenerationFailed', { error: error.message }));
    });
}