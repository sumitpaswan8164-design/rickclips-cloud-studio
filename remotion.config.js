import {Config} from '@remotion/cli/config';

// PNG video frames: JPEG frames make the compositor emit full-range yuvj420p,
// while the studio contract requires yuv420p (limited range, H.264).
Config.setVideoImageFormat('png');
Config.setOverwriteOutput(true);
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setCrf(16);
