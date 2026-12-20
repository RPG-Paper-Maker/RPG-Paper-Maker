/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useEffect, useState } from 'react';
import type { Picture } from '../models/Picture';
import '../styles/PictureThumbnail.css';

type Props = {
	picture: Picture;
	width: number;
	height: number;
	reserveSpace?: boolean;
	scale?: number;
};

function PictureThumbnail({ picture, width, height, reserveSpace = false, scale = 1 }: Props) {
	const [src, setSrc] = useState('');
	const [naturalWidth, setNaturalWidth] = useState<number>();

	useEffect(() => {
		let cancelled = false;
		setSrc('');
		const load = async () => {
			if (!picture.getPath()) {
				return;
			}
			const path = await picture.getPathOrBase64();
			if (!cancelled) {
				setSrc(path);
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [picture, picture.name, picture.isBR, picture.dlc]);

	if (!src) {
		return reserveSpace ? <div className='pictureThumbnail' style={{ width, height }} /> : null;
	}

	return (
		<div className='pictureThumbnail' style={reserveSpace ? { width, height } : undefined}>
			<img
				src={src}
				alt={picture.name}
				style={{
					maxWidth: width,
					maxHeight: height,
					width: scale !== 1 && naturalWidth ? naturalWidth * scale : undefined,
				}}
				onLoad={(e) => setNaturalWidth(e.currentTarget.naturalWidth)}
				draggable={false}
			/>
		</div>
	);
}

export default PictureThumbnail;
