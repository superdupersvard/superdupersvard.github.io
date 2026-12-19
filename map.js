import { getLayerVisibility, setLayerVisibility, subscribe } from './state_manager.js';
import { initExportArea, getRectangleLayer, isRectangleLayer, drawExportArea, setExportArea } from './export_area.js';
import { isExportMode } from './export_mode.js';
import { getTileUrl, getGeojsonUrl } from './server_settings.js';
import { t } from './i18n.js';

var mousePositionControl = new ol.control.MousePosition({
    className: 'custom-mouse-position',
    target: document.getElementById('mouse-position'),
    undefinedHTML: '&nbsp;'
});
function zoomToResolution(zoom) {
    return 156543.03392804097 / Math.pow(2, zoom);
}
function getLineWidth(map) {
    var zoom = map.getView().getZoom();
    return zoom >= 17 ? 6 : (zoom == 16 ? 5 : zoom / 5);
}
function createHatchPattern(lineWidth, interspace = 1, color = 'rgba(0,0,0,0.3)') {
    var canvas = document.createElement('canvas');
    var zoom = map.getView().getZoom();
    canvas.width = zoom * interspace;
    canvas.height = zoom * interspace;
    var ctx = canvas.getContext('2d');
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth * zoom / 4;
    ctx.beginPath();
    ctx.moveTo(0, zoom * interspace);
    ctx.lineTo(zoom * interspace, 0);
    ctx.stroke();
    ctx.moveTo(0, 0);
    ctx.lineTo(zoom * interspace, zoom * interspace);
    ctx.stroke();
    return ctx.createPattern(canvas, 'repeat');
}
function highlightStyle(feature, resolution) {
    return new ol.style.Style({
        stroke: new ol.style.Stroke({
            color: 'yellow',
            width: 8
        })
    });
}

function topo10StrokeStyle(type, dashStyle = 'solid') {
    return function(feature, resolution) {
        var width = (type === 'path') ? 10 : 15;

        var strokeConfig = {
            color: 'black',
            width: width / resolution,
            lineCap: 'butt'
        };

        if (dashStyle === 'dashed') {
            strokeConfig.lineDash = [75 / resolution, 12 / resolution];
        }
        else if (dashStyle === 'dotted') {
            strokeConfig.lineDash = [12 / resolution, 12 / resolution];
        }
        
        return new ol.style.Style({
            stroke: new ol.style.Stroke(strokeConfig)
        });
    };
}

function topo10RoadStyle(feature, resolution) {
    var pathType = feature.get('objekttyp');
    
    if (pathType === 'Traktorväg') {
        return topo10StrokeStyle('road', 'dashed')(feature, resolution);
    } else if (pathType === 'Cykelväg') {
        return topo10StrokeStyle('path', 'solid')(feature, resolution);
    } else if (pathType === 'Elljusspår') {
        return topo10StrokeStyle('path', 'solid')(feature, resolution);
    } else if (pathType === 'Parkväg') {
        return topo10StrokeStyle('path', 'solid')(feature, resolution);
    } else if (pathType === 'Gångstig') {
        return topo10StrokeStyle('path', 'dashed')(feature, resolution);
    }
 
    // Default style
    return topo10StrokeStyle('path', 'dotted')(feature, resolution);
}

const geojsonUrl = getGeojsonUrl();

// Add layer change listeners to update state when layers change
function addLayerChangeListeners() {
    const layerMappings = {
        topo10: 'topo10Visible',
        mtbTrails: 'mtbTrailsVisible',
        hikingTrails: 'hikingTrailsVisible',
        bicycleTrails: 'bicycleTrailsVisible',
        natureReserve: 'naturreservatVisible',
        accessRestrictions: 'tilltradesforbud',
        plannedLogging: 'plannedLoggingVisible'
    };

    map.getLayers().forEach(function(layer) {
        const layerId = layer.get('layerId');
        
        if (layerMappings[layerId]) {
            // For regular layers
            layer.on('change:visible', function() {
                setLayerVisibility(layerMappings[layerId], layer.getVisible());
            });
        } else if (layer.getLayers) {
            // For layer groups, listen to their children
            layer.getLayers().forEach(function(childLayer) {
                const childLayerId = childLayer.get('layerId');
                if (layerMappings[childLayerId]) {
                    childLayer.on('change:visible', function() {
                        setLayerVisibility(layerMappings[childLayerId], childLayer.getVisible());
                    });
                }
            });
        }
    });
}

// Subscribe to state changes to update map layers
subscribe((state, path, value) => {
    if (path.startsWith('layers.')) {
        const layerKey = path.split('.')[1];
        const reverseMappings = {
            topo10Visible: 'topo10',
            mtbTrailsVisible: 'mtbTrails',
            hikingTrailsVisible: 'hikingTrails',
            bicycleTrailsVisible: 'bicycleTrails',
            naturreservatVisible: 'natureReserve',
            tilltradesforbud: 'accessRestrictions',
            plannedLoggingVisible: 'plannedLogging'
        };
        
        const layerTitle = reverseMappings[layerKey];
        if (layerTitle) {
            updateMapLayerVisibility(layerTitle, value);
        }
    }
}, 'layers');

function updateMapLayerVisibility(layerId, visible) {
    map.getLayers().forEach(function(layer) {
        if (layer.get('layerId') === layerId) {
            layer.setVisible(visible);
        } else if (layer.getLayers) {
            // Check child layers in groups
            layer.getLayers().forEach(function(childLayer) {
                if (childLayer.get('layerId') === layerId) {
                    childLayer.setVisible(visible);

                    // If making child visible, also make parent group visible
                    if (visible) {
                        layer.setVisible(true);
                    }
                }
            });
        }
    });
}

var map = new ol.Map({
    controls: ol.control.defaults.defaults().extend([mousePositionControl]),
    target: 'map',

    layers: [
        new ol.layer.Group({
            title: t('layerBaseMaps'),
            layerId: 'baseMaps',
            i18nKey: 'layerBaseMaps',
            layers: [
                new ol.layer.Tile({
                    title: 'OpenTopoMap',
                    type: 'base',
                    visible: false,
                    source: new ol.source.XYZ({
                        url: 'https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png',
                        attributions: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://opentopomap.org">OpenTopoMap</a>'
                    })
                }),
                new ol.layer.Tile({
                    title: 'OpenStreetMap',
                    type: 'base',
                    visible: true,
                    source: new ol.source.OSM()
                }),
            ]
        }),
        new ol.layer.Tile({
            title: t('layerOverlay'),
            layerId: 'overlay',
            i18nKey: 'layerOverlay',
            source: new ol.source.XYZ({
                attributions: '',
                minZoom: 7,
                maxZoom: 16,
                url: getTileUrl(),
                tileSize: [256, 256]
            })
        }),
        new ol.layer.Vector({
            title: t('layerTopo10'),
            layerId: 'topo10',
            source: new ol.source.Vector({
                url: `${geojsonUrl}/topo10_missing_path.geojson`,
                format: new ol.format.GeoJSON()
            }),
            visible: getLayerVisibility('topo10Visible'),
            maxResolution: zoomToResolution(14),
            style: topo10RoadStyle
        }),
        new ol.layer.Group({
            title: t('layerTrails'),
            layerId: 'trails',
            i18nKey: 'layerTrails',
            layers: [
                new ol.layer.Vector({
                    title: t('layerMtbTrails'),
                    layerId: 'mtbTrails',
                    i18nKey: 'layerMtbTrails',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/trail_mtb.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('mtbTrailsVisible'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'red',
                                width: getLineWidth(map),
                            })
                        });
                    }
                }),
                new ol.layer.Vector({
                    title: t('layerHikingTrails'),
                    layerId: 'hikingTrails',
                    i18nKey: 'layerHikingTrails',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/trail_hiking.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('hikingTrailsVisible'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'purple',
                                width: getLineWidth(map),
                            })
                        });
                    }
                }),
                new ol.layer.Vector({
                    title: t('layerBicycleTrails'),
                    layerId: 'bicycleTrails',
                    i18nKey: 'layerBicycleTrails',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/trail_bicycle.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('bicycleTrailsVisible'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'blue',
                                width: getLineWidth(map),
                            })
                        });
                    }
                }),
            ]
        }),
        new ol.layer.Group({
            title: t('layerNature'),
            layerId: 'nature',
            i18nKey: 'layerNature',
            layers: [
                new ol.layer.Vector({
                    title: t('layerNatureReserve'),
                    layerId: 'natureReserve',
                    i18nKey: 'layerNatureReserve',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/naturreservat.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('naturreservatVisible'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'rgb(0,255,0)',
                                width: getLineWidth(map),
                            }),
                            fill: new ol.style.Fill({
                                color: createHatchPattern(.75, 3, 'rgba(0,255,0,0.3)')
                            })
                        });
                    }
                }),
                new ol.layer.Vector({
                    title: t('layerAccessRestrictions'),
                    layerId: 'accessRestrictions',
                    i18nKey: 'layerAccessRestrictions',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/tilltrade.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('tilltradesforbud'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'rgba(166,38,255,0.5)',
                                width: getLineWidth(map),
                            }),
                            fill: new ol.style.Fill({
                                color: createHatchPattern(1, 2, 'rgba(166,38,255,0.5)'),
                            })
                        });
                    }
                }),
                new ol.layer.Vector({
                    title: t('layerPlannedLogging'),
                    layerId: 'plannedLogging',
                    i18nKey: 'layerPlannedLogging',
                    source: new ol.source.Vector({
                        url: `${geojsonUrl}/anmaldavv.geojson`,
                        format: new ol.format.GeoJSON()
                    }),
                    visible: getLayerVisibility('plannedLoggingVisible'),
                    style: function(feature, resolution) {
                        return new ol.style.Style({
                            stroke: new ol.style.Stroke({
                                color: 'rgba(255,0,0,0.5)',
                                width: getLineWidth(map),
                            }),
                            fill: new ol.style.Fill({
                                color: createHatchPattern(1, 2, 'rgba(255,0,0,0.5)')
                            })
                        });
                    }
                }),
            ]
        }),
    ],
    view: new ol.View({
        center: [1506155, 7503082],
        zoom: 9,
    })
});

initExportArea(map);
var layerSwitcher = new ol.control.LayerSwitcher({
    tipLabel: t('layerLegend'),
    collapseTipLabel: t('collapseLegend')
});
map.addControl(layerSwitcher);

function updateLayerTitles(layers) {
    layers.forEach(function(layer) {
        const translationKey = layer.get('i18nKey');
        if (translationKey) {
            layer.set('title', t(translationKey));
        }
        if (layer.getLayers) {
            updateLayerTitles(layer.getLayers());
        }
    });
}

document.addEventListener('app-language-change', function() {
    updateLayerTitles(map.getLayers());
    layerSwitcher.renderPanel();
    layerSwitcher.tipLabel = t('layerLegend');
    layerSwitcher.collapseTipLabel = t('collapseLegend');
    layerSwitcher.updateButton();
});

addLayerChangeListeners();

var trailLayerIds = ['mtbTrails', 'hikingTrails', 'bicycleTrails'];
var selectInteraction = new ol.interaction.Select({
    layers: function(layer) {
        return trailLayerIds.includes(layer.get('layerId'));
    },
    style: highlightStyle
});
map.addInteraction(selectInteraction);

export function getTrailLayer() {
    var trailLayers = map.getLayers().getArray().find(function(layer) {
        return layer.get('layerId') === 'trails';
    });
    return trailLayers || null;
}

var dragPan;
map.getInteractions().forEach(function(interaction) {
    if (interaction instanceof ol.interaction.DragPan) {
        dragPan = interaction;
    }
});

map.on('pointermove', function(evt) {
    var pixel = map.getEventPixel(evt.originalEvent);
    var feature = map.forEachFeatureAtPixel(pixel, function(feature) {
        return feature;
    }, {layerFilter: isRectangleLayer });
    if (feature) {
        dragPan.setActive(false);
        map.getTargetElement().style.cursor = 'move';
    } else {
        dragPan.setActive(true);
        map.getTargetElement().style.cursor = '';
    }
});

function showPopupDialog(evt) {
    var foundFeatures = [];
    var trailFeatures = [];
    map.forEachFeatureAtPixel(evt.pixel, function(feature, layer) {
        if (layer && trailLayerIds.includes(layer.get('layerId'))) {
            var props = feature.getProperties();
            var namn = props['name'] || t('unknown');
            // Use OpenLayers' internal unique id for the feature
            trailFeatures.push({name: namn, feature: feature});
            foundFeatures.push('<div class="trail-popup-entry" data-uid="' + feature.ol_uid + '">' + namn + '</div>');
        }
        if (layer && layer.get('layerId') === 'accessRestrictions') {
            var props = feature.getProperties();
            var namn = props['OBJEKTNAMN'] || t('unknown');
            var frandatum = props['FRANDATUM'] || t('unknown');
            var tilldatum = props['TILLDATUM'] || t('unknown');
            foundFeatures.push(namn + '<br><b>' + t('from') + '</b> ' + frandatum + '<br><b>' + t('to') + '</b> ' + tilldatum);
        }
        if (layer && layer.get('layerId') === 'natureReserve') {
            var props = feature.getProperties();
            var namn = props['NAMN'] || t('unknown');
            foundFeatures.push(namn);
        }
        if (layer && layer.get('layerId') === 'plannedLogging') {
            var props = feature.getProperties();
            if (props['AvvSasong'] != 'Uppgift saknas') {
                var namn = props['AvvSasong'];
                foundFeatures.push(t('logging') + ' ' + namn);
            }
            else if (props['ArendeAr'] != 'Uppgift saknas') {
                var namn = props['ArendeAr'];
                foundFeatures.push(t('received') + ' ' + namn);
            }
        }
    });
    if (foundFeatures.length > 0) {
        popup.innerHTML = foundFeatures.join('<hr style="margin:4px 0;">');
        popup.style.left = (evt.originalEvent.pageX + 10) + 'px';
        popup.style.top = (evt.originalEvent.pageY - 10) + 'px';
        popup.style.display = 'block';
        
        // Highlight the clicked trail from the popup
        popup.querySelectorAll('.trail-popup-entry').forEach(function(entry) {
            entry.addEventListener('click', function(e) {
                var uid = entry.getAttribute('data-uid');
                // Find the feature by ol_uid
                var featureToHighlight = null;
                trailFeatures.forEach(function(obj) {
                    if (obj.feature.ol_uid == uid) {
                        featureToHighlight = obj.feature;
                    }
                });
                if (featureToHighlight) {
                    // Clear previous selection and add the clicked feature
                    selectInteraction.getFeatures().clear();
                    selectInteraction.getFeatures().push(featureToHighlight);
                }
            });
        });
    } else {
        popup.style.display = 'none';
    }
}

var popup = document.createElement('div');
popup.id = 'popup';
popup.style.position = 'absolute';
popup.style.background = 'white';
popup.style.padding = '8px';
popup.style.border = '1px solid black';
popup.style.borderRadius = '4px';
popup.style.display = 'none';
document.body.appendChild(popup);

map.on('singleclick', function(evt) {
    if (isExportMode()) {
        popup.style.display = 'none';
        drawExportArea(evt.coordinate, map);
    } else {
        showPopupDialog(evt);
    }
});

map.on('movestart', function() {
    popup.style.display = 'none';
});

var dragRectangle = null;
function updateRectangleTranslateInteraction() {
    if (dragRectangle) {
        map.removeInteraction(dragRectangle);
    }
    dragRectangle = new ol.interaction.Translate({
        features: new ol.Collection(getRectangleLayer().getSource().getFeatures())
    });
    map.addInteraction(dragRectangle);

    // Add the event listener here, after dragRectangle is created
    dragRectangle.on('translateend', function(evt) {
        var feature = evt.features.getArray()[0];
        var geometry = feature.getGeometry();
        var center = geometry.getInteriorPoint().getCoordinates();
        setExportArea(center);
    });
}

document.addEventListener('rectangleUpdate', function() {
    updateRectangleTranslateInteraction();
});

