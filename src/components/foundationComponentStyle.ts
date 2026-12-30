import type {FoundationEntity} from '../engine/measurements/measurementTypes';
import {isCmuWallMaterial} from '../engine/measurements/foundationMaterialCatalogue';

export const foundationColor = {
  wall:'#38bdf8', cmuWall:'#818cf8', pier:'#f59e0b', pierHeavy:'#fb7185', pierDeck:'#2dd4bf', footing:'#fbbf24', slab:'#94a3b8', waterproofing:'#c084fc',
  insulation:'#2dd4bf', drainage:'#fb923c', granular:'#a8a29e',
};

export interface FoundationPierVisualStyle {
  stroke: string;
  hoverStroke: string;
  fill: string;
  badgeText: string;
  doubleRing: boolean;
  labelPrefix: string;
}

export function foundationPierStyle(material: string | undefined): FoundationPierVisualStyle {
  const norm = material?.trim().toLowerCase();
  if (norm === 'helical pier heavy') {
    return {
      stroke: foundationColor.pierHeavy,
      hoverStroke: '#fda4af',
      fill: 'rgba(251, 113, 133, 0.22)',
      badgeText: '#fda4af',
      doubleRing: true,
      labelPrefix: 'Heavy-Duty Pier',
    };
  }
  if (norm === 'helical pier deck') {
    return {
      stroke: foundationColor.pierDeck,
      hoverStroke: '#5eead4',
      fill: 'rgba(45, 212, 191, 0.22)',
      badgeText: '#5eead4',
      doubleRing: false,
      labelPrefix: 'Deck Pier',
    };
  }
  return {
    stroke: foundationColor.pier,
    hoverStroke: '#fde68a',
    fill: 'rgba(245, 158, 11, 0.22)',
    badgeText: '#fde68a',
    doubleRing: false,
    labelPrefix: 'Standard Pier',
  };
}

export function foundationStroke(entity:FoundationEntity):string{
  if(entity.kind==='foundationPier')return foundationPierStyle(entity.foundation?.material).stroke;
  if(entity.kind==='foundationWall'&&isCmuWallMaterial(entity.foundation?.material))return foundationColor.cmuWall;
  if(entity.kind==='stripFooting'||entity.kind==='padFooting')return foundationColor.footing;
  if(entity.kind==='slab')return foundationColor.slab;
  if('purpose' in entity&&entity.purpose in foundationColor)
    return foundationColor[entity.purpose as keyof typeof foundationColor];
  return foundationColor.wall;
}
