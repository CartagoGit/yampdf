//go:build !linux && !darwin && !windows

package yampdf

import "os"

func secureCacheObject(_ string, _ os.FileInfo, _ bool) bool { return false }
