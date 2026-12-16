/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiOutlineClear } from 'react-icons/ai';
import { IoIosSend } from 'react-icons/io';
import { MdCheck, MdContentCopy, MdHistory, MdKeyboardArrowDown, MdKeyboardArrowRight } from 'react-icons/md';
import { useDispatch, useSelector } from 'react-redux';
import { BUTTON_TYPE, Constants, IO } from '../../common';
import { LocalFile } from '../../core/LocalFile';
import { Project } from '../../core/Project';
import { getEngineUpdate, type EngineUpdate } from '../../data/EngineVersion';
import { RootState, setErrorDialog } from '../../store';
import Button from '../Button';
import Flex from '../Flex';
import InputText from '../InputText';
import TextArea from '../TextArea';
import '../../styles/DialogError.css';
import Dialog, { Z_INDEX_LEVEL } from './Dialog';
import DialogManageBackups from './DialogManageBackups';
import FooterNoYes from './footers/FooterNoYes';
import FooterOK from './footers/FooterOK';

const GPU_FEATURES = ['gpu_compositing', '2d_canvas', 'rasterization', 'opengl', 'webgl', 'webgpu', 'video_decode'];

type GraphicsInformation = {
	error?: string;
	features?: Record<string, string>;
	info?: {
		auxAttributes?: Record<string, unknown>;
		gpuDevice?: {
			active?: boolean;
			deviceString?: string;
			driverVersion?: string;
			vendorId?: number;
			deviceId?: number;
		}[];
	};
};

export function summarizeGraphics(graphics: unknown): string {
	const data = (graphics ?? {}) as GraphicsInformation;
	if (data.error) {
		return `Error: ${data.error}`;
	}
	const aux = data.info?.auxAttributes ?? {};
	const lines = (Array.isArray(data.info?.gpuDevice) ? data.info.gpuDevice : []).map(
		(device) =>
			`GPU (${device.active ? 'active' : 'inactive'}): ${device.deviceString || `vendor ${device.vendorId} device ${device.deviceId}`}, driver ${device.driverVersion ?? 'unknown'}`,
	);
	for (const [label, key] of [
		['Renderer', 'glRenderer'],
		['OpenGL', 'glVersion'],
		['Display', 'displayType'],
		['DirectX 12', 'dx12FeatureLevel'],
		['Vulkan', 'vulkanVersion'],
	]) {
		if (aux[key] !== undefined && aux[key] !== '') {
			lines.push(`${label}: ${aux[key]}`);
		}
	}
	const features = GPU_FEATURES.filter((name) => data.features?.[name] !== undefined);
	if (features.length > 0) {
		lines.push(`Features: ${features.map((name) => `${name}=${data.features?.[name]}`).join(', ')}`);
	}
	return lines.join('\n') || '(empty)';
}

function DialogError() {
	const { t } = useTranslation();
	const dispatch = useDispatch();
	const errorDialog = useSelector((state: RootState) => state.projects.errorDialog);
	const [email, setEmail] = useState('');
	const [description, setDescription] = useState('');
	const [isOptionalOpen, setIsOptionalOpen] = useState(false);
	const [isCopied, setIsCopied] = useState(false);
	const [isClearCacheOpen, setIsClearCacheOpen] = useState(false);
	const [isClearingCache, setIsClearingCache] = useState(false);
	const [sendStatus, setSendStatus] = useState<{ ok: boolean; message: string } | null>(null);
	const [loading, setLoading] = useState(false);
	const [isBackupsOpen, setIsBackupsOpen] = useState(false);
	const [engineUpdate, setEngineUpdate] = useState<EngineUpdate | null>(null);
	const [isUpdateWarningAcknowledged, setIsUpdateWarningAcknowledged] = useState(false);

	useEffect(() => {
		setEngineUpdate(null);
		if (!errorDialog) {
			return;
		}
		let isCurrent = true;
		void getEngineUpdate().then((update) => {
			if (isCurrent) {
				setEngineUpdate(update);
			}
		});
		return () => {
			isCurrent = false;
		};
	}, [errorDialog]);

	if (!errorDialog) {
		return null;
	}

	const isBugReport = !!errorDialog.isBugReport;
	const isRestartRequired =
		Constants.IS_DESKTOP &&
		/Failed to fetch dynamically imported module|No handler registered for '/.test(errorDialog.message);
	const warning = isRestartRequired
		? t('error.dialog.restart.required')
		: engineUpdate
			? t('error.dialog.outdated', engineUpdate)
			: null;
	const isWarningShown = isRestartRequired || (!!warning && !isUpdateWarningAcknowledged);

	const sendErrorReport = async () => {
		setSendStatus(null);
		setLoading(true);
		try {
			const platform = Constants.IS_DESKTOP ? await IO.getOS() : 'web';
			const updaterVersion = Constants.IS_DESKTOP ? await IO.getUpdaterVersion() : undefined;
			const graphicsInformation = Constants.IS_DESKTOP ? await IO.getGraphicsInformation() : undefined;
			const message = graphicsInformation
				? `${errorDialog.message}\n\nGPU summary:\n${summarizeGraphics(graphicsInformation)}`
				: errorDialog.message;
			const res = await fetch('https://rpg-paper-maker.com/wp-json/rpm/v1/report', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					version: Project.VERSION || 'Not loaded',
					updaterVersion,
					os: `${platform} | ${navigator.userAgent}`,
					message,
					stack: errorDialog.stack,
					email,
					description: description.trim() ? description : undefined,
				}),
			});
			if (res.status === 429) {
				setSendStatus({ ok: false, message: t('error.dialog.send.too.many.requests') });
				setLoading(false);
				return;
			}
			if (!res.ok) {
				throw new Error(`${res.status} ${res.statusText}`);
			}
			setSendStatus({ ok: true, message: t('error.dialog.sent') });
		} catch (e) {
			setSendStatus({ ok: false, message: t('error.dialog.send.error', { error: (e as Error).message }) });
		}
		setLoading(false);
	};

	const handleCopy = async () => {
		const text = errorDialog.stack ? `${errorDialog.message.trim()}\n${errorDialog.stack}` : errorDialog.message;
		try {
			await navigator.clipboard.writeText(text);
			setIsCopied(true);
			setTimeout(() => setIsCopied(false), 1500);
		} catch {
			setIsCopied(false);
		}
	};

	const handleAcceptClearCache = async () => {
		setIsClearingCache(true);
		const all = await LocalFile.allStorage();
		for (const path of all) {
			await LocalFile.brutRemove(path);
		}
		window.location.reload();
	};

	const handleClose = () => {
		setIsUpdateWarningAcknowledged(false);
		setSendStatus(null);
		setDescription('');
		setIsOptionalOpen(false);
		dispatch(setErrorDialog(null));
	};

	const optionalFields = (
		<>
			<InputText
				value={email}
				onChange={setEmail}
				placeholder={t('error.dialog.optional.mail')}
				style={{ width: '100%', flexGrow: 0 }}
			/>
			<Flex column one className='dialogErrorDescription'>
				<TextArea
					text={description}
					onChange={setDescription}
					placeholder={t(isBugReport ? 'bug.report.dialog.description' : 'error.dialog.optional.description')}
					fillHeight
				/>
			</Flex>
		</>
	);

	const sendButton = (
		<Button
			icon={<IoIosSend />}
			buttonType={BUTTON_TYPE.PRIMARY}
			onClick={sendErrorReport}
			disabled={!!sendStatus || (isBugReport && description.trim().length === 0)}
			fillWidth
			medium
		>
			{t(isBugReport ? 'bug.report.dialog.send' : 'error.dialog.mail')}
		</Button>
	);

	return (
		<>
			<Dialog
				isOpen
				title={t(isBugReport ? 'bug.report.dialog.title' : 'error.dialog.title')}
				footer={
					isWarningShown ? (
						<FooterOK onOK={isRestartRequired ? handleClose : () => setIsUpdateWarningAcknowledged(true)} />
					) : undefined
				}
				onClose={handleClose}
				zIndex={Z_INDEX_LEVEL.LAYER_TOP}
				isLoading={loading}
				initialWidth='700px'
				initialHeight='400px'
			>
				{isWarningShown ? (
					<Flex column spaced>
						<p>{warning}</p>
					</Flex>
				) : (
					<Flex column spaced one>
						<p>{t(isBugReport ? 'bug.report.dialog.intro' : 'error.dialog.intro')}</p>
						{sendStatus ? (
							<div
								style={{
									color: sendStatus.ok ? 'var(--green-color)' : 'var(--red-color)',
								}}
							>
								{sendStatus.message}
							</div>
						) : (
							<Flex column spaced fillWidth one>
								{!isBugReport && (
									<div className='dialogErrorMessage'>
										<div className='dialogErrorMessageContent'>
											<pre>{errorDialog.message.trim()}</pre>
											{errorDialog.stack && (
												<details>
													<summary>{t('details')}</summary>
													<pre>{errorDialog.stack}</pre>
												</details>
											)}
										</div>
										<div className='dialogErrorCopy'>
											<Button
												icon={isCopied ? <MdCheck /> : <MdContentCopy />}
												title={t('copy')}
												onClick={handleCopy}
												square
												small
											/>
										</div>
									</div>
								)}
								{isBugReport ? optionalFields : sendButton}
								{!isBugReport && (
									<Flex centerV spaced>
										<div
											className='dialogErrorOptionalToggle'
											onClick={() => setIsOptionalOpen((value) => !value)}
										>
											{isOptionalOpen ? <MdKeyboardArrowDown /> : <MdKeyboardArrowRight />}
											{t('error.dialog.add.details')}
										</div>
										<Flex one />
										{!Constants.IS_DESKTOP && (
											<Button
												icon={<AiOutlineClear />}
												buttonType={BUTTON_TYPE.RED}
												onClick={() => setIsClearCacheOpen(true)}
											>
												{t('clear.all.cache')}
											</Button>
										)}
										{Project.current && (
											<Button icon={<MdHistory />} onClick={() => setIsBackupsOpen(true)}>
												{t('manage.backups')}
											</Button>
										)}
									</Flex>
								)}
								{!isBugReport && isOptionalOpen && optionalFields}
								{isBugReport && sendButton}
							</Flex>
						)}
					</Flex>
				)}
			</Dialog>
			{isClearCacheOpen && (
				<Dialog
					isOpen
					title={t('warning')}
					isLoading={isClearingCache}
					footer={<FooterNoYes onNo={() => setIsClearCacheOpen(false)} onYes={handleAcceptClearCache} />}
					onClose={() => setIsClearCacheOpen(false)}
					zIndex={Z_INDEX_LEVEL.LAYER_TOP}
				>
					<div className='warning textCenter'>{t('warning.clearing.cache')}</div>
				</Dialog>
			)}
			{Project.current && (
				<DialogManageBackups isOpen={isBackupsOpen} setIsOpen={setIsBackupsOpen} onAfterRestore={handleClose} />
			)}
		</>
	);
}

export default DialogError;
