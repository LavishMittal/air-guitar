let tracker;
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      const version='0.10.18';
      const {FilesetResolver,HandLandmarker}=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/+esm`);
      const files=await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/wasm`);
      // CPU inference stays off the UI/audio scheduling thread.
      tracker=await HandLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:data.model,delegate:'CPU'},runningMode:'VIDEO',numHands:2,
        minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5
      });
      self.postMessage({type:'ready'});
    }catch(error){self.postMessage({type:'error',message:error.message});}
  }else if(data.type==='frame'){
    try{
      const result=tracker.detectForVideo(data.bitmap,data.time);
      self.postMessage({type:'result',result,time:data.time});
    }catch(error){self.postMessage({type:'error',message:error.message});}
    finally{data.bitmap.close();}
  }
};
